import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { audit, type AuditActor } from "./audit.js";
import { LoyaltyError } from "./errors.js";
import { notifyCreditAdjustment } from "./member-notifications.js";
import { lockLedger, walletService } from "./wallets.js";

export type BulkAdjustmentInput = {
  memberIds: string[]; pointTypeId: string; amount: number; reason: string; expiryDays?: number; expiresAt?: string;
};
type SavedInput = BulkAdjustmentInput & { expiresAt?: string };
type RowResult = { memberId: string; status: "success" | "failed"; transactionId?: string; error?: string };

export async function bulkAdjustment(programId: string, actor: AuditActor, key: string, input: BulkAdjustmentInput | { batchId: string }) {
  const normalized = "batchId" in input ? null : { ...input, memberIds: [...input.memberIds].sort() };
  const hash = normalized ? createHash("sha256").update(JSON.stringify(normalized)).digest("hex") : null;
  const batch = await prisma.$transaction(async (tx) => {
    await lockLedger(tx, `bulk-adjust:${programId}:${key}`);
    const existing = await tx.creditBulkBatch.findUnique({ where: { programId_idempotencyKey: { programId, idempotencyKey: key } } });
    if (existing) {
      if (existing.operation !== "BULK_ADJUSTMENT" || (hash && existing.requestHash !== hash) || ("batchId" in input && existing.id !== input.batchId)) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
      return existing;
    }
    if (!normalized) throw new LoyaltyError("BULK_BATCH_NOT_FOUND", 404);
    const type = await tx.pointTypeDefinition.findFirst({ where: { id: normalized.pointTypeId, programId, isActive: true, archivedAt: null } });
    if (!type) throw new LoyaltyError("POINT_TYPE_NOT_FOUND", 404);
    if (normalized.expiryDays !== undefined && normalized.expiresAt !== undefined) throw new LoyaltyError("Use expiryDays or expiresAt, not both", 400);
    if (normalized.expiresAt && new Date(normalized.expiresAt).getTime() <= Date.now()) throw new LoyaltyError("POINT_EXPIRY_IN_PAST", 400);
    if (type.code !== "P" && normalized.expiryDays !== undefined && !type.expiryOptionsDays.includes(normalized.expiryDays)) throw new LoyaltyError("POINT_GRANT_EXPIRY_DURATION_NOT_ALLOWED", 400);
    if (normalized.amount > 0 && type.code === "P" && normalized.expiryDays === undefined && !normalized.expiresAt) throw new LoyaltyError("POINT_GRANT_EXPIRY_REQUIRED", 400);
    const saved: SavedInput = { ...normalized, ...(normalized.expiryDays === undefined ? {} : { expiresAt: new Date(Date.now() + normalized.expiryDays * 86400000).toISOString() }) };
    return tx.creditBulkBatch.create({ data: { programId, idempotencyKey: key, requestHash: hash, operation: "BULK_ADJUSTMENT", createdById: actor.id, totalRows: saved.memberIds.length, input: saved as unknown as Prisma.InputJsonValue } });
  });
  const saved = batch.input as unknown as SavedInput;
  const reported = new Set(((batch.report ?? []) as RowResult[]).map((row) => row.memberId));
  const pending = saved.memberIds.filter((id) => !reported.has(id)).slice(0, 10);
  for (const memberId of pending) {
    let notify = false;
    try {
      notify = await prisma.$transaction(async (tx) => {
        await lockLedger(tx, `bulk-adjust-batch:${batch.id}`);
        const current = await tx.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
        const report = (current.report ?? []) as RowResult[];
        if (report.some((row) => row.memberId === memberId)) return false;
        const transaction = await walletService.adjustWithTransaction(tx, programId, memberId, { pointTypeId: saved.pointTypeId }, saved.amount, saved.reason, actor, `bulk-adjust:${batch.id}:${memberId}`, saved.expiresAt ? new Date(saved.expiresAt) : undefined);
        report.push({ memberId, status: "success", transactionId: transaction.id });
        await audit(programId, actor, "CREDIT_ADJUSTMENT", "point_wallet", transaction.id, { batchId: batch.id, memberId, pointTypeId: saved.pointTypeId, amount: saved.amount, beforeBalance: transaction.balanceBefore, afterBalance: transaction.balanceAfter, expiresAt: transaction.expiresAt }, saved.reason, tx);
        await checkpoint(tx, report);
        return true;
      }, { timeout: 15000, maxWait: 15000 });
    } catch (error) {
      if (!(error instanceof LoyaltyError) || error.httpStatus >= 500) throw Object.assign(new LoyaltyError("BULK_ADJUSTMENT_INTERRUPTED", 503), { cause: error });
      await prisma.$transaction(async (tx) => {
        await lockLedger(tx, `bulk-adjust-batch:${batch.id}`);
        const current = await tx.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
        const report = (current.report ?? []) as RowResult[];
        if (report.some((row) => row.memberId === memberId)) return;
        report.push({ memberId, status: "failed", error: error.code });
        await audit(programId, actor, "CREDIT_BULK", "credit_bulk_batch", batch.id, { memberId, status: "failed", error: error.code }, saved.reason, tx);
        await checkpoint(tx, report);
      });
    }
    if (notify) await notifyCreditAdjustment(programId, memberId, saved.pointTypeId, saved.amount, saved.reason);
  }
  async function checkpoint(tx: Prisma.TransactionClient, report: RowResult[]) {
    const successRows = report.filter((row) => row.status === "success").length;
    const finished = report.length === saved.memberIds.length;
    await tx.creditBulkBatch.update({ where: { id: batch.id }, data: { report: report as Prisma.InputJsonValue, successRows, failedRows: report.length - successRows, status: !finished ? "PROCESSING" : successRows === report.length ? "COMPLETED" : successRows ? "PARTIAL" : "FAILED", completedAt: finished ? new Date() : null } });
    // Called only for a newly committed row while holding the batch lock.
    // Replays skip reported recipients, so the terminal event is appended once.
    if (finished) await audit(programId, actor, "CREDIT_BULK", "credit_bulk_batch", batch.id, {
      operation: "BULK_ADJUSTMENT_COMPLETED", batchId: batch.id,
      totalRows: saved.memberIds.length, successRows, failedRows: report.length - successRows,
      pointTypeId: saved.pointTypeId, amountPerMember: saved.amount,
      totalAmount: successRows * saved.amount, createdById: batch.createdById,
    }, saved.reason, tx);
  }
  const result = await prisma.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
  return { id: result.id, count: result.successRows, successRows: result.successRows, failedRows: result.failedRows, totalRows: result.totalRows, status: result.status, report: result.report, hasMore: result.status === "PROCESSING" };
}
