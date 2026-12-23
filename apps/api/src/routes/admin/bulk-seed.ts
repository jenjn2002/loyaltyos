import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { notifyCreditAdjustment } from "../../lib/member-notifications.js";
import { requireCapability } from "../../lib/permissions.js";
import { walletService } from "../../lib/wallets.js";
import { parseCsvRows } from "./credit-users.js";

const bodySchema = z.object({ format: z.enum(["json", "csv", "xlsx"]).default("csv"), content: z.string().optional(), rows: z.array(z.record(z.unknown())).max(500).optional(), sourceName: z.string().max(255).optional() });
type Report = { row: number; status: "success" | "failed"; error?: string; memberId?: string; pointTypeId?: string; amount?: number; transactionId?: string };
const keyOf = (key: string) => key.trim().replace(/[\s_-]/g, "").toLowerCase();

async function seedRows(body: z.infer<typeof bodySchema>) {
  if (body.format === "json") return body.rows ?? [];
  if (!body.content) throw new LoyaltyError("BULK_CONTENT_REQUIRED", 400);
  let rows: string[][];
  if (body.format === "csv") rows = parseCsvRows(body.content);
  else {
    const { Workbook } = await import("exceljs"); const workbook = new Workbook();
    await workbook.xlsx.load(Buffer.from(body.content, "base64") as never);
    rows = [];
    workbook.worksheets[0]?.eachRow((row) => { const values: string[] = []; row.eachCell((cell, column) => { values[column-1] = cell.text.trim(); }); if (values.some(Boolean)) rows.push(values); });
  }
  const header = rows.slice(0, 20).findIndex((row) => row.some((cell) => ["email", "memberid"].includes(keyOf(cell ?? ""))) && row.some((cell) => keyOf(cell ?? "") === "amount"));
  if (header < 0) throw new LoyaltyError("SEED_TABLE_HEADER_REQUIRED", 400);
  const fields = rows[header]!.map(keyOf);
  return rows.slice(header+1).map((row) => Object.fromEntries(fields.map((field, index) => [field, row[index] ?? ""])));
}

export function bulkSeedRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get("/admin/credits/seed/batches/:id", { preHandler: [requireCapability("wallet.view")] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const batch = await prisma.creditBulkBatch.findFirst({ where: { id, programId: request.programId, operation: "BULK_SEED" } });
    if (!batch) throw new LoyaltyError("BULK_BATCH_NOT_FOUND", 404);
    return reply.send({ data: batch });
  });
  app.post("/admin/credits/seed/import", { bodyLimit: 8*1024*1024, preHandler: [requireCapability("wallet.adjust")] }, async (request, reply) => {
    const body = bodySchema.parse(request.body);
    const key = request.headers["idempotency-key"];
    if (typeof key !== "string" || key.length < 8) throw new LoyaltyError("MISSING_IDEMPOTENCY_KEY", 400);
    const rows = (await seedRows(body)).map((row) => Object.fromEntries(Object.entries(row).map(([field, value]) => [keyOf(field), String(value ?? "").trim()])));
    if (!rows.length || rows.length > 500) throw new LoyaltyError("SEED_TABLE_ROW_LIMIT", 400);
    const requestHash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const batch = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`seed:${request.programId}:${key}`}))::text`;
      const existing = await tx.creditBulkBatch.findUnique({ where: { programId_idempotencyKey: { programId: request.programId, idempotencyKey: key } } });
      if (existing) { if (existing.requestHash !== requestHash) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409); return existing; }
      return tx.creditBulkBatch.create({ data: { programId: request.programId, operation: "BULK_SEED", idempotencyKey: key, requestHash, createdById: request.actor.id, sourceName: body.sourceName, totalRows: rows.length } });
    });
    async function checkpoint(tx: Prisma.TransactionClient, result: Report) {
      const current = await tx.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
      const report = (current.report ?? []) as unknown as Report[];
      const existing = report.find((row) => row.row === result.row); if (existing) return existing;
      report.push(result); report.sort((a,b) => a.row-b.row);
      const successRows = report.filter((row) => row.status === "success").length;
      await tx.creditBulkBatch.update({ where: { id: batch.id }, data: { report: report as unknown as Prisma.InputJsonValue, successRows, failedRows: report.length-successRows, status: report.length < rows.length ? "PROCESSING" : successRows === rows.length ? "COMPLETED" : successRows ? "PARTIAL" : "FAILED", completedAt: report.length === rows.length ? new Date() : null } });
      if (report.length === rows.length) await audit(request.programId, request.actor, "CREDIT_BULK", "credit_bulk_batch", batch.id, { operation: "BULK_SEED", successRows, failedRows: report.length-successRows }, undefined, tx);
      return result;
    }
    for (const [index, row] of rows.entries()) {
      try {
        const outcome = await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`seed-batch:${batch.id}`}))::text`;
          const state = await tx.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
          if ((state.report as unknown as Report[]).some((entry) => entry.row === index+2)) return null;
          if (!/^-?\d+$/.test(row.amount ?? "") || !Number.isSafeInteger(Number(row.amount)) || !Number(row.amount)) throw new LoyaltyError("Seed amount must be a non-zero whole number; decimals and commas are not allowed", 400);
          if (!row.reason || row.reason.length < 5 || !/\p{L}/u.test(row.reason) || /^(.)\1+$/u.test(row.reason)) throw new LoyaltyError("Enter a meaningful Seed reason with at least 5 characters", 400);
          if (!row.memberid && !row.email) throw new LoyaltyError("Seed requires a member ID or email", 400);
          const members = await tx.member.findMany({ where: { programId: request.programId, deletedAt: null, status: "ACTIVE", ...(row.memberid ? { id: row.memberid } : { email: { equals: row.email, mode: "insensitive" } }) }, take: 2 });
          if (members.length !== 1 || (row.memberid && row.email && members[0]!.email?.toLowerCase() !== row.email.toLowerCase())) throw new LoyaltyError("Seed member was not found or identifiers are ambiguous", 400);
          const pointType = await tx.pointTypeDefinition.findFirst({ where: { programId: request.programId, code: (row.pointtype || row.credittype || "").toUpperCase(), isActive: true, archivedAt: null } });
          if (!pointType || !["P","R"].includes(pointType.code)) throw new LoyaltyError("Choose P or R as the Seed point type", 400);
          if (row.expirydays && (!/^\d+$/.test(row.expirydays) || !Number.isSafeInteger(Number(row.expirydays)) || Number(row.expirydays) < 1 || Number(row.expirydays) > 36600 || (pointType.code !== "P" && !pointType.expiryOptionsDays.includes(Number(row.expirydays))))) throw new LoyaltyError("Batch expiry duration is not allowed", 400);
          if (Number(row.amount) > 0 && pointType.code === "P" && !row.expirydays && !row.expiresat) throw new LoyaltyError("POINT_GRANT_EXPIRY_REQUIRED", 400);
          if (row.expiresat && row.expirydays) throw new LoyaltyError("Use expiryDays or expiresAt, not both", 400);
          const expiresAt = row.expirydays ? new Date(Date.now()+Number(row.expirydays)*86400000) : row.expiresat ? new Date(row.expiresat) : undefined;
          if (expiresAt && !Number.isFinite(expiresAt.getTime())) throw new LoyaltyError("Invalid batch expiry date", 400);
          const amount = Number(row.amount), member = members[0]!;
          const transaction = await walletService.adjustWithTransaction(tx, request.programId, member.id, { pointTypeId: pointType.id }, amount, row.reason, request.actor, `seed:${batch.id}:${index}`, amount > 0 ? expiresAt : undefined);
          await audit(request.programId, request.actor, "CREDIT_ADJUSTMENT", "point_wallet", transaction.id, { batchId: batch.id, memberId: member.id, pointTypeId: pointType.id, amount, beforeBalance: transaction.balanceBefore, afterBalance: transaction.balanceAfter, expiresAt: transaction.expiresAt }, row.reason, tx);
          await checkpoint(tx, { row: index+2, status: "success", memberId: member.id, pointTypeId: pointType.id, amount, transactionId: transaction.id });
          return { memberId: member.id, pointTypeId: pointType.id, amount, reason: row.reason };
        }, { timeout: 15000 });
        if (outcome) await notifyCreditAdjustment(request.programId, outcome.memberId, outcome.pointTypeId, outcome.amount, outcome.reason);
      } catch (error) {
        if (!(error instanceof LoyaltyError) || error.httpStatus >= 500) {
          throw Object.assign(new LoyaltyError("BULK_SEED_INTERRUPTED", 503), { cause: error });
        }
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`seed-batch:${batch.id}`}))::text`;
          await checkpoint(tx, { row: index+2, status: "failed", error: error instanceof Error ? error.message : "Seed failed" });
        });
      }
    }
    const result = await prisma.creditBulkBatch.findUniqueOrThrow({ where: { id: batch.id } });
    return reply.status(201).send({ data: result });
  });
  done();
}
