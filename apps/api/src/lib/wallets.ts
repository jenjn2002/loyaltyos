import { createHash, randomUUID } from "node:crypto";
import { earnedWalletTotals } from "@loyaltyos/badges";

import type {
  CustomPointTransaction,
  PointBankTransaction,
  PointExchangeStatus,
  PointTypeDefinition,
  Prisma,
  PrismaClient,
} from "@prisma/client";

import { prisma } from "../db.js";
import { audit } from "./audit.js";
import { rewardRefundPlan } from "./reward-refund-plan.js";
import { LoyaltyError } from "./errors.js";
import { businessDayStart, currentCreditValue, programBook, redemptionSchedule } from "./program-book.js";
import { localDate } from "./occasion-schedule.js";
import { formatPointExchangeReason } from "./exchange-reason.js";
import { recordWalletMilestones } from "./wallet-badges.js";
import { addCalendarMonths, zonedClock } from "./calendar-months.js";
import { DEFAULT_PROGRAM_BOOK } from "./program-book.js";

export const POINT_TYPE_CODES = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
export const POINT_EXPIRY_MODES = ["NEVER", "AFTER_DAYS", "FIXED_DATE", "PER_GRANT"] as const;
export const POINT_GIVE_SOURCES = ["BALANCE", "ALLOWANCE"] as const;
export const BANK_CYCLE_RETURN_TYPES = ["RETURN", "PROJECT_RETURN"] as const;

export interface PointTypeSelector {
  pointTypeId?: string;
  pointTypeCode?: string;
}

export interface LedgerActor {
  type: string;
  id: string;
}

export interface PointIssueInput {
  memberId: string;
  programId: string;
  amount: number;
  source: string;
  reason: string;
  idempotencyKey: string;
  pointTypeId?: string;
  metadata?: Record<string, unknown>;
  expiresAt?: Date;
  /** Internal funding already moved from the bank into an approved project escrow. */
  skipBankDebit?: boolean;
}

type Tx = Prisma.TransactionClient;

const DAY_MS = 86_400_000;

function exchangeDocumentNumber(now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const token = randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  return `EXC-${date}-${token}`;
}

function json(value: Record<string, unknown> | undefined): Prisma.InputJsonValue | undefined {
  return value as Prisma.InputJsonValue | undefined;
}

function auditedWalletBalances(transactions: CustomPointTransaction[]) {
  return transactions.map((entry) => ({
    transactionId: entry.id, memberId: entry.memberId, pointTypeId: entry.pointTypeId,
    amount: entry.amount, beforeBalance: entry.balanceAfter - entry.amount, afterBalance: entry.balanceAfter,
  }));
}

function assertPositiveInteger(value: number, code = "POINT_AMOUNT_INVALID"): void {
  if (!Number.isInteger(value) || value <= 0) throw new LoyaltyError(code, 400);
}

function pointTypeWhere(programId: string, selector: PointTypeSelector) {
  if (selector.pointTypeId) return { id: selector.pointTypeId, programId };
  if (selector.pointTypeCode) return { code: selector.pointTypeCode.toUpperCase(), programId };
  throw new LoyaltyError("POINT_TYPE_REQUIRED", 400);
}

async function resolvePointType(
  db: Tx | PrismaClient,
  programId: string,
  selector: PointTypeSelector,
  activeOnly = true,
) {
  const pointType = await db.pointTypeDefinition.findFirst({
    where: {
      ...pointTypeWhere(programId, selector),
      ...(activeOnly ? { isActive: true, archivedAt: null } : {}),
    },
  });
  if (!pointType) throw new LoyaltyError("POINT_TYPE_NOT_FOUND", 404);
  return pointType;
}

function expiryFor(
  pointType: Pick<PointTypeDefinition, "createdAt" | "expiryMode" | "expiryDays" | "fixedExpiryAt">,
  explicitExpiry?: Date,
  now = new Date(),
): Date | null {
  if (pointType.expiryMode === "NEVER") return null;
  if (pointType.expiryMode === "AFTER_DAYS") {
    if (!pointType.expiryDays) throw new LoyaltyError("POINT_EXPIRY_DAYS_REQUIRED", 409);
    const expiryAt = new Date(pointType.createdAt.getTime() + pointType.expiryDays * DAY_MS);
    if (expiryAt <= now) throw new LoyaltyError("POINT_EXPIRY_IN_PAST", 409);
    return expiryAt;
  }
  if (pointType.expiryMode === "FIXED_DATE") {
    if (!pointType.fixedExpiryAt) throw new LoyaltyError("POINT_FIXED_EXPIRY_REQUIRED", 409);
    if (pointType.fixedExpiryAt <= now) throw new LoyaltyError("POINT_EXPIRY_IN_PAST", 409);
    return pointType.fixedExpiryAt;
  }
  if (!explicitExpiry) throw new LoyaltyError("POINT_GRANT_EXPIRY_REQUIRED", 400);
  if (explicitExpiry <= now) throw new LoyaltyError("POINT_EXPIRY_IN_PAST", 400);
  return explicitExpiry;
}

async function ensureWallet(tx: Tx, memberId: string, programId: string, pointTypeId: string) {
  return tx.customPointWallet.upsert({
    where: { memberId_pointTypeId: { memberId, pointTypeId } },
    create: { memberId, programId, pointTypeId },
    update: {},
  });
}


export async function lockLedger(tx: Tx, programId: string): Promise<void> {
  // Serialize the hash chain per program. Without this lock, two concurrent
  // transactions can legitimately read the same previous hash and fork the
  // otherwise append-only chain.
  // pg_advisory_xact_lock returns PostgreSQL's `void` type. Prisma attempts to
  // deserialize every selected column, so cast the function result to text
  // while retaining the same transaction-scoped lock.
  await tx.$queryRaw<{ locked: string }>`
    SELECT pg_advisory_xact_lock(hashtext(${programId}))::text AS locked
  `;
}

function ledgerHash(input: {
  programId: string;
  memberId: string;
  pointTypeId: string;
  action: string;
  amount: number;
  balanceAfter: number;
  source: string;
  idempotencyKey: string;
  previousHash: string | null;
}): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

async function appendLedgerTransaction(
  tx: Tx,
  input: Omit<Prisma.CustomPointTransactionUncheckedCreateInput, "previousHash" | "recordHash" | "hashVersion">,
): Promise<CustomPointTransaction> {
  await lockLedger(tx, input.programId);
  const head = await latestLedgerHead(tx, input.programId);
  const previousHash = head?.recordHash ?? null;
  const now = new Date();
  const createdAt =
    head && head.createdAt.getTime() >= now.getTime()
      ? new Date(head.createdAt.getTime() + 1)
      : now;
  const metadata = (input.metadata ?? {}) as Prisma.InputJsonValue;
  const expiresAt = input.expiresAt == null
    ? null
    : input.expiresAt instanceof Date ? input.expiresAt : new Date(input.expiresAt);
  const payload: LedgerHashPayload = {
    walletId: input.walletId,
    memberId: input.memberId,
    programId: input.programId,
    pointTypeId: input.pointTypeId,
    action: input.action,
    amount: input.amount,
    balanceBefore: input.balanceBefore ?? null,
    balanceAfter: input.balanceAfter,
    source: input.source ?? "manual",
    reason: input.reason ?? null,
    message: input.message ?? null,
    category: input.category ?? null,
    categoryId: input.categoryId ?? null,
    counterpartyMemberId: input.counterpartyMemberId ?? null,
    sourcePointTypeId: input.sourcePointTypeId ?? null,
    destinationPointTypeId: input.destinationPointTypeId ?? null,
    exchangeRateId: input.exchangeRateId ?? null,
    exchangeRequestId: input.exchangeRequestId ?? null,
    actorType: input.actorType ?? null,
    actorId: input.actorId ?? null,
    reversedFromId: input.reversedFromId ?? null,
    idempotencyKey: input.idempotencyKey,
    expiresAt,
    metadata: metadata as Prisma.JsonValue,
    createdAt,
    previousHash,
    hashVersion: 2,
  };
  return tx.customPointTransaction.create({
    data: {
      ...input,
      ...payload,
      metadata,
      recordHash: ledgerHashV2(payload),
    },
  });
}
type LedgerHashPayload = Pick<
  CustomPointTransaction,
  | "walletId"
  | "memberId"
  | "programId"
  | "pointTypeId"
  | "action"
  | "amount"
  | "balanceBefore"
  | "balanceAfter"
  | "source"
  | "reason"
  | "message"
  | "category"
  | "categoryId"
  | "counterpartyMemberId"
  | "sourcePointTypeId"
  | "destinationPointTypeId"
  | "exchangeRateId"
  | "exchangeRequestId"
  | "actorType"
  | "actorId"
  | "reversedFromId"
  | "idempotencyKey"
  | "expiresAt"
  | "metadata"
  | "createdAt"
  | "previousHash"
  | "hashVersion"
>;

function canonicalJson(value: unknown): string {
  const normalize = (input: unknown): unknown => {
    if (input instanceof Date) return input.toISOString();
    if (Array.isArray(input)) return input.map(normalize);
    if (input && typeof input === "object") {
      return Object.fromEntries(
        Object.entries(input).sort(([left], [right]) => left.localeCompare(right))
          .map(([key, item]) => [key, normalize(item)]),
      );
    }
    return input;
  };
  return JSON.stringify(normalize(value));
}

function ledgerHashV2(input: LedgerHashPayload): string {
  return createHash("sha256").update(canonicalJson(input)).digest("hex");
}

function ledgerHashForTransaction(transaction: CustomPointTransaction): string | null {
  if (transaction.hashVersion === 1) {
    return ledgerHash({
      programId: transaction.programId,
      memberId: transaction.memberId,
      pointTypeId: transaction.pointTypeId,
      action: transaction.action,
      amount: transaction.amount,
      balanceAfter: transaction.balanceAfter,
      source: transaction.source,
      idempotencyKey: transaction.idempotencyKey,
      previousHash: transaction.previousHash,
    });
  }
  if (transaction.hashVersion !== 2) return null;
  return ledgerHashV2({
    walletId: transaction.walletId,
    memberId: transaction.memberId,
    programId: transaction.programId,
    pointTypeId: transaction.pointTypeId,
    action: transaction.action,
    amount: transaction.amount,
    balanceBefore: transaction.balanceBefore,
    balanceAfter: transaction.balanceAfter,
    source: transaction.source,
    reason: transaction.reason,
    message: transaction.message,
    category: transaction.category,
    categoryId: transaction.categoryId,
    counterpartyMemberId: transaction.counterpartyMemberId,
    sourcePointTypeId: transaction.sourcePointTypeId,
    destinationPointTypeId: transaction.destinationPointTypeId,
    exchangeRateId: transaction.exchangeRateId,
    exchangeRequestId: transaction.exchangeRequestId,
    actorType: transaction.actorType,
    actorId: transaction.actorId,
    reversedFromId: transaction.reversedFromId,
    idempotencyKey: transaction.idempotencyKey,
    expiresAt: transaction.expiresAt,
    metadata: transaction.metadata ?? {},
    createdAt: transaction.createdAt,
    previousHash: transaction.previousHash,
    hashVersion: transaction.hashVersion,
  });
}

async function latestLedgerHead(tx: Tx, programId: string) {
  return tx.customPointTransaction.findFirst({
    where: { programId, recordHash: { not: null } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { recordHash: true, createdAt: true },
  });
}
type BankLedgerHashPayload = {
  bankId: string;
  programId: string;
  pointTypeId: string;
  amount: number;
  balanceAfter: number;
  type: string;
  reason: string;
  actorId: string;
  cycleId: string | null;
  idempotencyKey: string;
  createdAt: Date;
  previousHash: string | null;
  hashVersion: number;
};

function bankLedgerHash(input: BankLedgerHashPayload): string {
  return createHash("sha256").update(canonicalJson(input)).digest("hex");
}

async function appendBankTransaction(
  tx: Tx,
  input: Omit<Prisma.PointBankTransactionUncheckedCreateInput, "previousHash" | "recordHash" | "hashVersion">,
): Promise<PointBankTransaction> {
  await lockLedger(tx, `bank:${input.programId}`);
  const head = await tx.pointBankTransaction.findFirst({
    where: { programId: input.programId, hashVersion: 2, recordHash: { not: null } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { recordHash: true, createdAt: true },
  });
  const now = new Date();
  const createdAt = head && head.createdAt.getTime() >= now.getTime()
    ? new Date(head.createdAt.getTime() + 1)
    : now;
  const payload: BankLedgerHashPayload = {
    bankId: input.bankId,
    programId: input.programId,
    pointTypeId: input.pointTypeId,
    amount: input.amount,
    balanceAfter: input.balanceAfter,
    type: input.type,
    reason: input.reason,
    actorId: input.actorId,
    cycleId: input.cycleId ?? null,
    idempotencyKey: input.idempotencyKey,
    createdAt,
    previousHash: head?.recordHash ?? null,
    hashVersion: 2,
  };
  return tx.pointBankTransaction.create({
    data: { ...input, ...payload, recordHash: bankLedgerHash(payload) },
  });
}

function bankLedgerHashForTransaction(transaction: PointBankTransaction): string | null {
  if (transaction.hashVersion !== 2) return null;
  return bankLedgerHash({
    bankId: transaction.bankId,
    programId: transaction.programId,
    pointTypeId: transaction.pointTypeId,
    amount: transaction.amount,
    balanceAfter: transaction.balanceAfter,
    type: transaction.type,
    reason: transaction.reason,
    actorId: transaction.actorId,
    cycleId: transaction.cycleId,
    idempotencyKey: transaction.idempotencyKey,
    createdAt: transaction.createdAt,
    previousHash: transaction.previousHash,
    hashVersion: transaction.hashVersion,
  });
}

interface LedgerCommon {
  memberId: string;
  programId: string;
  pointType: PointTypeDefinition;
  action: string;
  source: string;
  idempotencyKey: string;
  reason?: string;
  message?: string;
  category?: string;
  categoryId?: string;
  counterpartyMemberId?: string;
  sourcePointTypeId?: string;
  destinationPointTypeId?: string;
  exchangeRateId?: string;
  exchangeRequestId?: string;
  actor?: LedgerActor;
  metadata?: Record<string, unknown>;
}

interface CreditLedgerInput extends LedgerCommon {
  amount: number;
  explicitExpiry?: Date;
  restoredLots?: { amount: number; expiresAt: Date | null }[];
  reversedFromId?: string;
}

interface DebitLedgerInput extends LedgerCommon {
  lotIds?: string[];
  amount: number;
  /** Expiration must consume its own batch, even when other batches sort first. */
  lotId?: string;
}

interface DebitResult {
  transaction: CustomPointTransaction & { balanceBefore: number };
  consumedLots: { lotId: string; amount: number; expiresAt: Date | null }[];
  idempotent: boolean;
}

function assertSameLedgerRequest(
  existing: CustomPointTransaction,
  input: LedgerCommon,
  signedAmount: number,
): void {
  if (
    existing.memberId !== input.memberId ||
    existing.pointTypeId !== input.pointType.id ||
    existing.action !== input.action ||
    existing.amount !== signedAmount ||
    existing.source !== input.source
  ) {
    throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
  }
}

async function creditWallet(tx: Tx, input: CreditLedgerInput) {
  await lockLedger(tx, input.programId);
  const existing = await tx.customPointTransaction.findUnique({
    where: {
      programId_idempotencyKey: {
        programId: input.programId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    assertSameLedgerRequest(existing, input, input.amount);
    return {
      ...existing,
      balanceBefore: existing.balanceAfter - existing.amount,
      idempotent: true,
    };
  }

  assertPositiveInteger(input.amount);
  const member = await tx.member.findFirst({ where: { id: input.memberId, programId: input.programId, status: "ACTIVE", deletedAt: null }, select: { id: true } });
  if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
  let explicitExpiry = input.explicitExpiry;
  if (input.restoredLots === undefined && !explicitExpiry && input.pointType.code === "P" && input.pointType.expiryMode === "PER_GRANT") {
    const policy = await programBook(tx, input.programId);
    const days = input.pointType.expiryOptionsDays.includes(policy.defaultPExpiryDays) ? policy.defaultPExpiryDays : input.pointType.expiryOptionsDays[0] ?? policy.defaultPExpiryDays;
    explicitExpiry = new Date(Date.now() + days * DAY_MS);
  }
  const calculatedExpiry = input.restoredLots === undefined ? expiryFor(input.pointType, explicitExpiry) : undefined;
  if (
    input.restoredLots &&
    input.restoredLots.reduce((sum, lot) => sum + lot.amount, 0) !== input.amount
  ) {
    throw new LoyaltyError("POINT_RESTORED_LOTS_INVALID", 409);
  }
  const wallet = await ensureWallet(tx, input.memberId, input.programId, input.pointType.id);
  const updated = await tx.customPointWallet.update({
    where: { id: wallet.id },
    data: {
      balance: { increment: input.amount },
      totalEarned: { increment: input.amount },
    },
  });
  const transaction = await appendLedgerTransaction(tx, {
    walletId: wallet.id,
    memberId: input.memberId,
    programId: input.programId,
    pointTypeId: input.pointType.id,
    action: input.action,
    amount: input.amount,
    balanceBefore: wallet.balance,
    balanceAfter: updated.balance,
    source: input.source,
    reason: input.reason,
    message: input.message,
    category: input.category,
    categoryId: input.categoryId,
    counterpartyMemberId: input.counterpartyMemberId,
    sourcePointTypeId: input.sourcePointTypeId,
    destinationPointTypeId: input.destinationPointTypeId,
    exchangeRateId: input.exchangeRateId,
    exchangeRequestId: input.exchangeRequestId,
    actorType: input.actor?.type,
    actorId: input.actor?.id,
    reversedFromId: input.reversedFromId,
    idempotencyKey: input.idempotencyKey,
    expiresAt: calculatedExpiry,
    metadata: json(input.metadata) ?? {},
  });

  const lots = input.restoredLots ?? [
    {
      amount: input.amount,
      expiresAt: calculatedExpiry ?? null,
    },
  ];
  for (const lot of lots) {
    if (lot.amount <= 0) continue;
    await tx.customPointLot.create({
      data: {
        walletId: wallet.id,
        memberId: input.memberId,
        programId: input.programId,
        pointTypeId: input.pointType.id,
        grantTransactionId: transaction.id,
        originalAmount: lot.amount,
        remainingAmount: lot.amount,
        expiresAt: lot.expiresAt,
      },
    });
  }
  await recordWalletMilestones(tx, input.memberId, input.programId);
  return { ...transaction, balanceBefore: wallet.balance, idempotent: false };
}

async function debitWallet(tx: Tx, input: DebitLedgerInput): Promise<DebitResult> {
  await lockLedger(tx, input.programId);
  const existing = await tx.customPointTransaction.findUnique({
    where: {
      programId_idempotencyKey: {
        programId: input.programId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    assertSameLedgerRequest(existing, input, -input.amount);
    return {
      transaction: {
        ...existing,
        balanceBefore: existing.balanceAfter + Math.abs(existing.amount),
      },
      consumedLots: [],
      idempotent: true,
    };
  }

  assertPositiveInteger(input.amount);
  const wallet = await ensureWallet(tx, input.memberId, input.programId, input.pointType.id);
  const now = new Date();
  const clearing = input.action === "EXPIRATION" || input.action === "CLEARANCE";
  const lots = await tx.customPointLot.findMany({
    where: { walletId: wallet.id, remainingAmount: { gt: 0 }, ...(input.lotId ? { id: input.lotId } : input.lotIds ? { id: { in: input.lotIds } } : {}) },
    orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }, {id:"asc"}],
  });
  // A delayed worker must never make expired credits spendable. Keep the
  // check under the ledger lock so Give, Redeem and corrections see one state.
  const respectsExpiry = input.pointType.code !== "R" && input.pointType.expiryMode !== "NEVER";
  const overdue = clearing || !respectsExpiry ? 0 : lots.reduce((sum, lot) => sum + (lot.expiresAt && lot.expiresAt <= now ? lot.remainingAmount : 0), 0);
  if (input.lotIds && lots.reduce((sum, lot) => sum + (!respectsExpiry || !lot.expiresAt || lot.expiresAt > now ? lot.remainingAmount : 0), 0) < input.amount) throw new LoyaltyError("POINT_BATCH_INSUFFICIENT", 422);
  if (!clearing && (!input.pointType.allowNegativeBalance || ["P", "R"].includes(input.pointType.code)) && wallet.balance - overdue < input.amount) throw new LoyaltyError("POINT_INSUFFICIENT_BALANCE", 422);
  if (!clearing) await recordWalletMilestones(tx, input.memberId, input.programId);

  if (input.pointType.allowNegativeBalance && !["P", "R"].includes(input.pointType.code)) {
    await tx.customPointWallet.update({
      where: { id: wallet.id },
      data: {
        balance: { decrement: input.amount },
        totalSpent: { increment: input.amount },
      },
    });
  } else {
    const updated = await tx.customPointWallet.updateMany({
      where: { id: wallet.id, balance: { gte: input.amount } },
      data: {
        balance: { decrement: input.amount },
        totalSpent: { increment: input.amount },
      },
    });
    if (updated.count !== 1) throw new LoyaltyError("POINT_INSUFFICIENT_BALANCE", 422);
  }

  let remaining = input.amount;
  const consumedLots: DebitResult["consumedLots"] = [];
  for (const lot of lots) {
    if (remaining <= 0) break;
    if (!clearing && respectsExpiry && lot.expiresAt && lot.expiresAt <= now) continue;
    const consumed = Math.min(remaining, lot.remainingAmount);
    await tx.customPointLot.update({
      where: { id: lot.id },
      data: { remainingAmount: { decrement: consumed } },
    });
    consumedLots.push({ lotId: lot.id, amount: consumed, expiresAt: lot.expiresAt });
    remaining -= consumed;
  }

  const updated = await tx.customPointWallet.findUniqueOrThrow({ where: { id: wallet.id } });
  const signedAmount = -input.amount;
  const metadata = {
    ...input.metadata,
    ...(consumedLots.length > 0
      ? {
          consumedLots: consumedLots.map((lot) => ({
            lotId: lot.lotId,
            amount: lot.amount,
            expiresAt: lot.expiresAt?.toISOString() ?? null,
          })),
        }
      : {}),
  };
  const transaction = await appendLedgerTransaction(tx, {
    walletId: wallet.id,
    memberId: input.memberId,
    programId: input.programId,
    pointTypeId: input.pointType.id,
    action: input.action,
    amount: signedAmount,
    balanceBefore: wallet.balance,
    balanceAfter: updated.balance,
    source: input.source,
    reason: input.reason,
    message: input.message,
    category: input.category,
    categoryId: input.categoryId,
    counterpartyMemberId: input.counterpartyMemberId,
    sourcePointTypeId: input.sourcePointTypeId,
    destinationPointTypeId: input.destinationPointTypeId,
    exchangeRateId: input.exchangeRateId,
    exchangeRequestId: input.exchangeRequestId,
    actorType: input.actor?.type,
    actorId: input.actor?.id,
    idempotencyKey: input.idempotencyKey,
    expiresAt: null,
    metadata: json(metadata) ?? {},
  });
  if (!clearing) await recordWalletMilestones(tx, input.memberId, input.programId);
  return {
    transaction: { ...transaction, balanceBefore: wallet.balance },
    consumedLots,
    idempotent: false,
  };
}

async function activeAllowance(tx: Tx, memberId: string, pointType: PointTypeDefinition) {
  const now = new Date();
  const current = await tx.pointAllowance.findFirst({
    where: {
      memberId,
      pointTypeId: pointType.id,
      cycleStart: { lte: now },
      cycleEnd: { gt: now },
    },
    orderBy: { cycleStart: "desc" },
  });
  if (current) return current;
  const base = pointType.allowanceAmount;
  if (base == null) throw new LoyaltyError("POINT_ALLOWANCE_NOT_CONFIGURED", 409);
  const previous = pointType.allowanceCarryOver
    ? await tx.pointAllowance.findFirst({
        where: { memberId, pointTypeId: pointType.id },
        orderBy: { cycleEnd: "desc" },
      })
    : null;
  const allocated = base + (previous?.remaining ?? 0);
  return tx.pointAllowance.create({
    data: {
      memberId,
      programId: pointType.programId,
      pointTypeId: pointType.id,
      cycleStart: now,
      cycleEnd: new Date(now.getTime() + pointType.allowanceCycleDays * DAY_MS),
      allocated,
      remaining: allocated,
    },
  });
}

async function centralBankPointTypeId(tx: Tx | PrismaClient, programId: string): Promise<string> {
  const pointTypes = await tx.pointTypeDefinition.findMany({
    where: { programId, code: { in: ["P", "R"] } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, code: true },
  });
  const central = pointTypes.find((pointType) => pointType.code === "P") ?? pointTypes[0];
  if (!central) throw new LoyaltyError("POINT_BANK_DISABLED", 409);
  return central.id;
}

export async function getCentralBankPointType(programId: string) {
  const pointTypeId = await centralBankPointTypeId(prisma, programId);
  return prisma.pointTypeDefinition.findFirstOrThrow({ where: { id: pointTypeId, programId } });
}

async function ensureBank(tx: Tx, programId: string, _pointTypeId: string) {
  const pointTypeId = await centralBankPointTypeId(tx, programId);
  const bank = await tx.pointBank.upsert({
    where: { programId_pointTypeId: { programId, pointTypeId } }, create: { programId, pointTypeId }, update: {},
  });
  await tx.$queryRaw`SELECT "id" FROM "PointBank" WHERE "id" = ${bank.id} FOR UPDATE`;
  const openCycles = await tx.pointBankCycle.findMany({ where: { programId, status: "OPEN" }, orderBy: [{ pointTypeId: "asc" }, { startsAt: "desc" }] });
  const centralCycle = openCycles.find((cycle) => cycle.pointTypeId === pointTypeId) ?? openCycles[0];
  if (centralCycle && centralCycle.pointTypeId !== pointTypeId) await tx.pointBankCycle.update({ where: { id: centralCycle.id }, data: { pointTypeId } });
  for (const cycle of openCycles) if (cycle.id !== centralCycle?.id) await tx.pointBankCycle.update({ where: { id: cycle.id }, data: { status: "CLOSED", clearedAt: new Date(), clearedBy: "system:bank", clearReason: "Replaced by consolidated cycle bank; funds retained in total bank" } });
  const legacyBanks = await tx.pointBank.findMany({ where: { programId, id: { not: bank.id }, balance: { gt: 0 } }, orderBy: { id: "asc" } });
  for (const legacy of legacyBanks) {
    await tx.$queryRaw`SELECT "id" FROM "PointBank" WHERE "id" = ${legacy.id} FOR UPDATE`;
    const current = await tx.pointBank.findUniqueOrThrow({ where: { id: legacy.id } });
    if (!current.balance) continue;
    await tx.pointBank.update({ where: { id: legacy.id }, data: { balance: 0 } });
    const combined = await tx.pointBank.update({ where: { id: bank.id }, data: { balance: { increment: current.balance } } });
    await appendBankTransaction(tx, { bankId: legacy.id, programId, pointTypeId: legacy.pointTypeId, amount: -current.balance, balanceAfter: 0, type: "BANK_CONSOLIDATION", reason: "Move existing funds to cycle bank", actorId: "system:bank", idempotencyKey: `bank-consolidate-out:${legacy.id}` });
    await appendBankTransaction(tx, { bankId: bank.id, programId, pointTypeId, amount: current.balance, balanceAfter: combined.balance, type: "BANK_CONSOLIDATION", reason: "Combine existing funds in cycle bank", actorId: "system:bank", idempotencyKey: `bank-consolidate-in:${legacy.id}` });
  }
  return tx.pointBank.findUniqueOrThrow({ where: { id: bank.id } });
}

// Caller holds the bank row lock, so a cycle can only clear the balance once.
export async function clearCycleBank(tx: Tx, bank: { id: string; balance: number }, cycle: { id: string; programId: string; pointTypeId: string }, actorId: string, reason: string): Promise<number> {
  if (bank.balance <= 0) return 0;
  await tx.pointBank.update({ where: { id: bank.id }, data: { balance: 0 } });
  await appendBankTransaction(tx, {
    bankId: bank.id, programId: cycle.programId, pointTypeId: cycle.pointTypeId,
    amount: -bank.balance, balanceAfter: 0, type: "CYCLE_CLEAR", reason, actorId,
    cycleId: cycle.id, idempotencyKey: `cycle-clear:${cycle.id}`,
  });
  return bank.balance;
}

export async function createNextBankCycle(tx: Tx, cycle: { id: string; programId: string; pointTypeId: string; startsAt: Date; endsAt: Date; repeatIntervalMonths: number; repeatAnchorAt?: Date | null; repeatTimezone?: string; automaticFund: number; clearBankOnClose: boolean; note: string | null }, opening: number) {
  if (!cycle.repeatIntervalMonths) return;
  const startsAt = cycle.endsAt;
  const anchor = cycle.repeatAnchorAt ?? cycle.endsAt;
  const repeatTimezone = cycle.repeatTimezone ?? DEFAULT_PROGRAM_BOOK.timezone;
  const startClock = zonedClock(startsAt, repeatTimezone), anchorClock = zonedClock(anchor, repeatTimezone);
  const elapsedMonths = (startClock.getUTCFullYear() - anchorClock.getUTCFullYear()) * 12 + startClock.getUTCMonth() - anchorClock.getUTCMonth();
  const endsAt = addCalendarMonths(anchor, elapsedMonths + cycle.repeatIntervalMonths, repeatTimezone);
  await tx.pointBankCycle.create({ data: { programId: cycle.programId, pointTypeId: cycle.pointTypeId, startsAt, endsAt, opening, clearBankOnClose: true, repeatIntervalMonths: cycle.repeatIntervalMonths, repeatAnchorAt: anchor, repeatTimezone, automaticFund: cycle.automaticFund, note: cycle.note } });
}

export async function activateBankCycle(tx: Tx, programId: string) {
  const pointTypeId = await centralBankPointTypeId(tx, programId);
  const bank = await ensureBank(tx, programId, pointTypeId);
  const cycle = await tx.pointBankCycle.findFirst({ where: { programId, pointTypeId, status: "OPEN", startsAt: { lte: new Date() }, endsAt: { gt: new Date() }, fundedAt: null, automaticFund: { gt: 0 } } });
  if (!cycle) return;
  const updated = await tx.pointBank.update({ where: { id: bank.id }, data: { balance: { increment: cycle.automaticFund } } });
  await appendBankTransaction(tx, { bankId: bank.id, programId, pointTypeId, amount: cycle.automaticFund, balanceAfter: updated.balance, type: "ISSUANCE", reason: "Scheduled cycle funding", actorId: "system:bank-cycle", cycleId: cycle.id, idempotencyKey: `cycle-fund:${cycle.id}` });
  await tx.pointBankCycle.update({ where: { id: cycle.id }, data: { fundedAt: new Date() } });
}

export async function closeExpiredBankCycle(tx: Tx, programId: string, pointTypeId: string): Promise<void> {
  const centralPointTypeId = await centralBankPointTypeId(tx, programId);
  const bank = await tx.pointBank.findUnique({ where: { programId_pointTypeId: { programId, pointTypeId: centralPointTypeId } } });
  if (!bank) return;
  await tx.$queryRaw`SELECT "id" FROM "PointBank" WHERE "id" = ${bank.id} FOR UPDATE`;
  const cycle = await tx.pointBankCycle.findFirst({ where: { programId, pointTypeId: centralPointTypeId, status: "OPEN", endsAt: { lte: new Date() } }, orderBy: { endsAt: "asc" } });
  if (!cycle) return;
  const currentBank = await tx.pointBank.findUniqueOrThrow({ where: { id: bank.id } });
  const reason = "Automatic bank cycle close";
  const cleared = await clearCycleBank(tx, currentBank, cycle, "system:bank-cycle", reason);
  const closing = 0;
  const status = "CLEARED";
  const updated = await tx.pointBankCycle.update({ where: { id: cycle.id }, data: { status, closing, clearedAt: new Date(), clearedBy: "system:bank-cycle", clearReason: reason } });
  await audit(programId, { type: "SYSTEM", id: "system:bank-cycle" }, "CREDIT_BANK", "point_bank_cycle", cycle.id, { status, pointTypeId, closing, clearedPoints: cleared, endsAt: updated.endsAt }, reason, tx);
  await createNextBankCycle(tx, { ...cycle, pointTypeId: centralPointTypeId }, closing);
}

export async function closeExpiredBankCycles(): Promise<void> {
  const programs = await prisma.pointBankCycle.findMany({ where: { status: "OPEN" }, distinct: ["programId"], select: { programId: true } });
  for (const { programId } of programs) {
    await prisma.$transaction(async (tx) => {
      const pointTypeId = await centralBankPointTypeId(tx, programId);
      await ensureBank(tx, programId, pointTypeId);
      for (let period = 0; period < 1200; period += 1) {
        const due = await tx.pointBankCycle.findFirst({ where: { programId, pointTypeId, status: "OPEN", endsAt: { lte: new Date() } } });
        if (!due) break;
        await closeExpiredBankCycle(tx, programId, pointTypeId);
      }
      await activateBankCycle(tx, programId);
    }, { timeout: 30000 });
  }
}

async function debitBank(
  tx: Tx,
  input: {
    programId: string;
    pointTypeId: string;
    amount: number;
    type: string;
    reason: string;
    actorId: string;
    idempotencyKey: string;
    cycleId?: string;
    countsAsAllocation?: boolean;
  },
) {
  const existing = await tx.pointBankTransaction.findUnique({
    where: {
      programId_idempotencyKey: {
        programId: input.programId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    if (
      existing.pointTypeId !== input.pointTypeId ||
      existing.amount !== -input.amount ||
      existing.type !== input.type
    )
      throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
    return existing;
  }
  const bank = await ensureBank(tx, input.programId, input.pointTypeId);
  await closeExpiredBankCycle(tx, input.programId, input.pointTypeId);
  const centralPointTypeId = await centralBankPointTypeId(tx, input.programId);
  if (input.countsAsAllocation !== false) {
    const active = await tx.pointBankCycle.findFirst({ where: { programId: input.programId, pointTypeId: centralPointTypeId, status: "OPEN", startsAt: { lte: new Date() }, endsAt: { gt: new Date() } } });
    if (!active) throw new LoyaltyError("POINT_BANK_CYCLE_REQUIRED", 409);
    await activateBankCycle(tx, input.programId);
  }
  const changed = await tx.pointBank.updateMany({
    where: { id: bank.id, balance: { gte: input.amount } },
    data: { balance: { decrement: input.amount } },
  });
  if (changed.count !== 1) throw new LoyaltyError("POINT_BANK_INSUFFICIENT", 422);
  const updated = await tx.pointBank.findUniqueOrThrow({ where: { id: bank.id } });
  const activeCycle = input.cycleId
    ? null
    : await tx.pointBankCycle.findFirst({
        where: {
          programId: input.programId,
          pointTypeId: centralPointTypeId,
          status: "OPEN",
          startsAt: { lte: new Date() },
          endsAt: { gte: new Date() },
        },
        orderBy: { startsAt: "desc" },
        select: { id: true },
      });
  const cycleId = input.cycleId ?? activeCycle?.id;
  const transaction = await appendBankTransaction(tx, {
    bankId: bank.id,
    programId: input.programId,
    pointTypeId: input.pointTypeId,
    amount: -input.amount,
    balanceAfter: updated.balance,
    type: input.type,
    reason: input.reason,
    actorId: input.actorId,
    idempotencyKey: input.idempotencyKey,
    cycleId,
  });
  if (cycleId && input.countsAsAllocation !== false) {
    await tx.pointBankCycle.update({
      where: { id: cycleId },
      data: { allocated: { increment: input.amount } },
    });
  }
  return transaction;
}

async function creditBank(
  tx: Tx,
  input: {
    programId: string;
    pointTypeId: string;
    amount: number;
    type: string;
    reason: string;
    actorId: string;
    idempotencyKey: string;
    cycleId?: string;
  },
) {
  const existing = await tx.pointBankTransaction.findUnique({
    where: {
      programId_idempotencyKey: {
        programId: input.programId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    if (
      existing.pointTypeId !== input.pointTypeId ||
      existing.amount !== input.amount ||
      existing.type !== input.type
    )
      throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
    return existing;
  }
  const bank = await ensureBank(tx, input.programId, input.pointTypeId);
  await closeExpiredBankCycle(tx, input.programId, input.pointTypeId);
  const centralPointTypeId = await centralBankPointTypeId(tx, input.programId);
  // Funding belongs to an open cycle, including one scheduled to start later.
  const fundingCycle = input.type === "ISSUANCE"
    ? await tx.pointBankCycle.findFirst({
      where: { programId: input.programId, pointTypeId: centralPointTypeId, status: "OPEN", endsAt: { gt: new Date() } },
        select: { id: true },
      })
    : null;
  if (input.type === "ISSUANCE" && !fundingCycle) throw new LoyaltyError("POINT_BANK_CYCLE_REQUIRED", 409);
  const updated = await tx.pointBank.update({
    where: { id: bank.id },
    data: { balance: { increment: input.amount } },
  });
  const activeCycle = input.cycleId || fundingCycle
    ? null
    : await tx.pointBankCycle.findFirst({
        where: {
          programId: input.programId,
          pointTypeId: centralPointTypeId,
          status: "OPEN",
          startsAt: { lte: new Date() },
          endsAt: { gte: new Date() },
        },
        orderBy: { startsAt: "desc" },
        select: { id: true },
      });
  const transaction = await appendBankTransaction(tx, {
    bankId: bank.id,
    programId: input.programId,
    pointTypeId: input.pointTypeId,
    amount: input.amount,
    balanceAfter: updated.balance,
    type: input.type,
    reason: input.reason,
    actorId: input.actorId,
    idempotencyKey: input.idempotencyKey,
    cycleId: input.cycleId ?? fundingCycle?.id ?? activeCycle?.id,
  });
  const cycleId = input.cycleId ?? fundingCycle?.id ?? activeCycle?.id;
  if (
    cycleId &&
    BANK_CYCLE_RETURN_TYPES.includes(input.type as (typeof BANK_CYCLE_RETURN_TYPES)[number])
  ) {
    const reduced = await tx.pointBankCycle.updateMany({
      where: { id: cycleId, allocated: { gte: input.amount } },
      data: { allocated: { decrement: input.amount } },
    });
    if (reduced.count === 0) {
      await tx.pointBankCycle.update({
        where: { id: cycleId },
        data: { allocated: 0 },
      });
    }
  }
  return transaction;
}

export const CREDIT_RECOGNITION_TEMPLATE = {
  key: "credit-recognition",
  name: "Credit & Recognition (P/R)",
  description:
      "P-credit expiry is selected per seeded batch; Give spends owned balance with an optional period limit.",
} as const;

export class WalletService {
  constructor(private readonly db: PrismaClient = prisma) {}

  async earn(input: {
    memberId: string;
    programId: string;
    amount: number;
    source: string;
    idempotencyKey: string;
    pointTypeId?: string;
    metadata?: Record<string, unknown>;
    expiresAt?: Date;
  }) {
    assertPositiveInteger(input.amount);
    return this.db.$transaction(async (tx) => {
      await lockLedger(tx, input.programId);
      const member = await tx.member.findFirst({
        where: {
          id: input.memberId,
          programId: input.programId,
          deletedAt: null,
          status: "ACTIVE",
        },
      });
      if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
      const pointType = input.pointTypeId
        ? await resolvePointType(tx, input.programId, {
            pointTypeId: input.pointTypeId,
          })
        : await tx.pointTypeDefinition.findFirst({
            where: {
              programId: input.programId,
              isPrimary: true,
              isActive: true,
              archivedAt: null,
            },
          });
      if (!pointType) throw new LoyaltyError("PRIMARY_POINT_TYPE_NOT_CONFIGURED", 409);
      // Replaying a historical earn must never charge today's bank. New earns
      // use the same governed funding path as Seed, within this ledger lock.
      const existing = await tx.customPointTransaction.findUnique({ where: { programId_idempotencyKey: { programId: input.programId, idempotencyKey: input.idempotencyKey } } });
      if (!existing && pointType.bankEnabled) {
        await debitBank(tx, {
          programId: input.programId, pointTypeId: pointType.id, amount: input.amount,
          type: "AUTO_ISSUANCE", reason: `Automatic credit: ${input.source}`,
          actorId: input.source, idempotencyKey: `${input.idempotencyKey}:bank`,
        });
      }
      const transaction = await creditWallet(tx, {
        memberId: input.memberId,
        programId: input.programId,
        pointType,
        amount: input.amount,
        action: "EARN",
        source: input.source,
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata,
        explicitExpiry: input.expiresAt,
        actor: { type: "SYSTEM", id: input.source },
      });
      return {
        transactionId: transaction.id,
        amount: transaction.amount,
        multiplier: 1,
        balanceAfter: transaction.balanceAfter,
        idempotent: transaction.idempotent,
      };
    });
  }

  /** Issue a configured administrative/standing grant and consume its bank when governed. */
  async issue(input: PointIssueInput) {
    assertPositiveInteger(input.amount);
    if (!input.reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    return this.db.$transaction((tx) => this.issueWithTransaction(tx, input));
  }

  async issueWithTransaction(tx: Prisma.TransactionClient, input: PointIssueInput) {
    await lockLedger(tx, input.programId);
    assertPositiveInteger(input.amount);
    if (!input.reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    const member = await tx.member.findFirst({
      where: {
        id: input.memberId,
        programId: input.programId,
        deletedAt: null,
        status: "ACTIVE",
      },
    });
    if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
    const pointType = input.pointTypeId
      ? await resolvePointType(tx, input.programId, { pointTypeId: input.pointTypeId })
      : await tx.pointTypeDefinition.findFirst({
          where: {
            programId: input.programId,
            isPrimary: true,
            isActive: true,
            archivedAt: null,
          },
        });
    if (!pointType) throw new LoyaltyError("PRIMARY_POINT_TYPE_NOT_CONFIGURED", 409);
    if (pointType.bankEnabled && !input.skipBankDebit) {
      await debitBank(tx, {
        programId: input.programId,
        pointTypeId: pointType.id,
        amount: input.amount,
        type: "AUTO_ISSUANCE",
        reason: input.reason.trim(),
        actorId: input.source,
        idempotencyKey: `${input.idempotencyKey}:bank`,
      });
    }
    const transaction = await creditWallet(tx, {
      memberId: input.memberId,
      programId: input.programId,
      pointType,
      amount: input.amount,
      action: "GRANT",
      source: input.source,
      reason: input.reason.trim(),
      idempotencyKey: input.idempotencyKey,
      metadata: input.metadata,
      explicitExpiry: input.expiresAt,
      actor: { type: "SYSTEM", id: input.source },
    });
    return {
      transactionId: transaction.id,
      amount: transaction.amount,
      multiplier: 1,
      balanceAfter: transaction.balanceAfter,
      idempotent: transaction.idempotent,
    };
  }

  async reserveProjectBudgetWithTransaction(
    tx: Prisma.TransactionClient,
    input: { programId: string; pointTypeId: string; amount: number; projectId: string; actorId: string; idempotencyKey: string },
  ) {
    return debitBank(tx, {
      ...input,
      type: "PROJECT_FUNDING",
      reason: `Project funding · ${input.projectId}`,
    });
  }

  async returnProjectBudgetWithTransaction(
    tx: Prisma.TransactionClient,
    input: { programId: string; pointTypeId: string; amount: number; projectId: string; actorId: string; idempotencyKey: string },
  ) {
    return creditBank(tx, {
      ...input,
      type: "PROJECT_RETURN",
      reason: `Unused project budget returned · ${input.projectId}`,
    });
  }

  async redeem(input: {
    memberId: string;
    programId: string;
    amount: number;
    source: string;
    idempotencyKey: string;
    pointTypeId?: string;
    metadata?: Record<string, unknown>;
  }) {
    assertPositiveInteger(input.amount);
    return this.db.$transaction(async (tx) => {
      await lockLedger(tx, input.programId);
      const [member, pointType] = await Promise.all([
        tx.member.findFirst({
          where: {
            id: input.memberId,
            programId: input.programId,
            deletedAt: null,
            status: "ACTIVE",
          },
        }),
        input.pointTypeId
          ? resolvePointType(tx, input.programId, { pointTypeId: input.pointTypeId })
          : tx.pointTypeDefinition.findFirst({
              where: {
                programId: input.programId,
                isPrimary: true,
                isActive: true,
                archivedAt: null,
              },
            }),
      ]);
      if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
      if (!pointType) throw new LoyaltyError("PRIMARY_POINT_TYPE_NOT_CONFIGURED", 409);
      if (!pointType.redeemable) throw new LoyaltyError("POINT_REDEMPTION_DISABLED", 409);
      const result = await debitWallet(tx, {
        memberId: input.memberId,
        programId: input.programId,
        pointType,
        amount: input.amount,
        action: "REDEEM",
        source: input.source,
        actor: { type: "SYSTEM", id: input.source },
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata,
      });
      return {
        transactionId: result.transaction.id,
        amount: result.transaction.amount,
        balanceAfter: result.transaction.balanceAfter,
        idempotent: result.idempotent,
      };
    });
  }

  async pointTypes(programId: string, includeArchived = false) {
    return this.db.pointTypeDefinition.findMany({
      where: { programId, code: { in: ["P", "R"] }, ...(includeArchived ? {} : { archivedAt: null }) },
      include: {
        outgoingTransferRules: {
          orderBy: { createdAt: "asc" },
          include: {
            destinationType: {
              select: { id: true, code: true, name: true, isActive: true, archivedAt: true },
            },
          },
        },
      },
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  async memberWallets(memberId: string, programId: string, adminView = false, includeZero = false) {
    // Read current balances after settling due batches, even between worker runs.
    await this.expire(programId, undefined, undefined, false, memberId);
    const [types, wallets, allowances, expirationTotals, expiryLots] = await Promise.all([
      this.db.pointTypeDefinition.findMany({
        where: {
          programId,
          code: { in: ["P", "R"] },
          isActive: true,
          archivedAt: null,
          ...(adminView ? {} : { showOnMemberProfile: true }),
        },
        include: {
          outgoingTransferRules: {
            where: {
              isActive: true,
              destinationType: { isActive: true, archivedAt: null },
            },
            include: {
              destinationType: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unitLabel: true,
                  color: true,
                },
              },
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      this.db.customPointWallet.findMany({ where: { memberId, programId } }),
      this.db.pointAllowance.findMany({
        where: { memberId, programId, cycleEnd: { gt: new Date() } },
        orderBy: { cycleStart: "desc" },
      }),
      this.db.customPointTransaction.groupBy({
        by: ["pointTypeId"],
        where: {
          memberId,
          programId,
          action: { in: ["EXPIRATION", "EXPIRATION_RESET"] },
        },
        _sum: { amount: true },
      }),
      this.db.customPointLot.findMany({
        where: { memberId, programId, pointType: { code: "P" }, remainingAmount: { gt: 0 }, expiresAt: { gt: new Date() } },
        select: { id: true, pointTypeId: true, grantTransactionId: true, originalAmount: true, remainingAmount: true, expiresAt: true, grantTransaction: { select: { createdAt: true, amount: true } } },
        orderBy: [{ expiresAt: "asc" }, {createdAt:"asc"}, { id: "asc" }],
      }),
    ]);
    const walletByType = new Map(wallets.map((wallet) => [wallet.pointTypeId, wallet]));
    const earned = await earnedWalletTotals(this.db, wallets);
    const expiredByType = new Map(
      expirationTotals.map((entry) => [entry.pointTypeId, Math.max(0, -(entry._sum.amount ?? 0))]),
    );
    const allowanceByType = new Map<string, (typeof allowances)[number]>();
    const expiryLotsByType = new Map<string, Array<{ amount: number; expiresAt: string }>>();
    for (const lot of expiryLots) {
      if (!lot.expiresAt) continue;
      const values = expiryLotsByType.get(lot.pointTypeId) ?? [];
      const expiresAt = lot.expiresAt.toISOString();
      const existing = values.find((entry) => entry.expiresAt === expiresAt);
      if (existing) existing.amount += lot.remainingAmount;
      else values.push({ amount: lot.remainingAmount, expiresAt });
      expiryLotsByType.set(lot.pointTypeId, values);
    }
    const batchesByType = new Map<string, Array<{ id: string; grantTransactionId: string; grantedAt: string | null; originalAmount: number; remainingAmount: number; expiresAt: string }>>();
    for (const lot of expiryLots) {
      if (!lot.expiresAt) continue;
      const batches = batchesByType.get(lot.pointTypeId) ?? [];
      const expiresAt = lot.expiresAt.toISOString();
      const existing = batches.find((batch)=>batch.grantTransactionId===lot.grantTransactionId && batch.expiresAt===expiresAt);
      if (existing) existing.remainingAmount += lot.remainingAmount;
      else batches.push({ id: `${lot.grantTransactionId}:${expiresAt}`, grantTransactionId: lot.grantTransactionId, grantedAt: lot.grantTransaction?.createdAt?.toISOString() ?? null, originalAmount: lot.grantTransaction?.amount ?? lot.originalAmount, remainingAmount: lot.remainingAmount, expiresAt });
      batchesByType.set(lot.pointTypeId, batches);
    }
    for (const allowance of allowances) {
      if (!allowanceByType.has(allowance.pointTypeId))
        allowanceByType.set(allowance.pointTypeId, allowance);
    }
    return types
      .map((pointType) => {
        const wallet = walletByType.get(pointType.id);
        const allowance = allowanceByType.get(pointType.id);
        return {
          pointTypeId: pointType.id,
          code: pointType.code,
          name: pointType.name,
          unitLabel: pointType.unitLabel,
          description: pointType.description,
          icon: pointType.icon,
          color: pointType.color,
          expiryMode: pointType.expiryMode,
          expiryDays: pointType.expiryDays,
          fixedExpiryAt: pointType.fixedExpiryAt,
          expiryAt:
            pointType.expiryMode === "AFTER_DAYS" && pointType.expiryDays
              ? new Date(pointType.createdAt.getTime() + pointType.expiryDays * DAY_MS)
              : pointType.expiryMode === "FIXED_DATE"
                ? pointType.fixedExpiryAt
                : null,
          expiryWarningDays: pointType.expiryWarningDays,
          allowManualAdjustment: pointType.allowManualAdjustment,
          transferable: pointType.transferable,
          redeemable: pointType.redeemable,
          exchangeable: pointType.exchangeable,
          cashEligible: pointType.cashEligible,
          bankEnabled: pointType.bankEnabled,
          giveEnabled: pointType.giveEnabled,
          giveSource: "BALANCE",
          requireGiveMessage: pointType.requireGiveMessage,
          allowMultiRecipient: pointType.allowMultiRecipient,
          maxRecipients: pointType.maxRecipients,
          pairLimit: pointType.pairLimit,
          pairLimitPeriodDays: pointType.pairLimitPeriodDays,
          balance: wallet?.balance ?? 0,
          totalEarned: wallet ? earned.get(wallet.id) ?? wallet.totalEarned : 0,
          totalSpent: wallet?.totalSpent ?? 0,
          expiredPoints: expiredByType.get(pointType.id) ?? 0,
          expiryLots: expiryLotsByType.get(pointType.id) ?? [],
          creditBatches: batchesByType.get(pointType.id) ?? [],
          allowance:
            pointType.giveEnabled &&
            pointType.allowanceAmount != null
              ? {
                  allocated: pointType.allowanceAmount === 0 ? 0 : allowance?.allocated ?? pointType.allowanceAmount ?? 0,
                  remaining: pointType.allowanceAmount === 0 ? 0 : allowance?.remaining ?? pointType.allowanceAmount ?? 0,
                  cycleStart: allowance?.cycleStart ?? null,
                  cycleEnd: allowance?.cycleEnd ?? null,
                  cycleDays: pointType.allowanceCycleDays,
                }
              : null,
          transferTargets: pointType.outgoingTransferRules.map((rule) => ({
            ...rule.destinationType,
            sourceAmount: rule.sourceAmount,
            destinationAmount: rule.destinationAmount,
          })),
          showZeroBalance: pointType.showZeroBalance,
          isPrimary: pointType.isPrimary,
        };
      })
      .filter(
        (wallet) =>
          adminView ||
          includeZero ||
          wallet.showZeroBalance ||
          wallet.balance !== 0 ||
          wallet.expiredPoints > 0 ||
          (wallet.allowance?.remaining ?? 0) !== 0,
      );
  }

  async applyCreditRecognitionTemplate(programId: string) {
    return this.db.$transaction(async (tx) => {
      const [conflicts, existingPrimary] = await Promise.all([
        tx.pointTypeDefinition.findMany({
          where: { programId, code: { in: ["P", "R"] } },
          select: { code: true },
        }),
        tx.pointTypeDefinition.findFirst({
          where: { programId, isPrimary: true, archivedAt: null },
          select: { id: true },
        }),
      ]);
      if (conflicts.length > 0) throw new LoyaltyError("POINT_TEMPLATE_CODE_CONFLICT", 409);
      const p = await tx.pointTypeDefinition.create({
        data: {
          programId,
          code: "P",
          name: "P-credit",
          unitLabel: "P-credit",
          description:
            "Project Wallet. Each Seed batch expires independently; cash rewards are redeemed from P-credit only.",
          color: "#eab308",
          expiryWarningDays: [30, 15, 7],
          expiryMode: "PER_GRANT",
          expiryDays: null,
          expiryOptionsDays: [180, 365],
          transferable: true,
          redeemable: true,
          exchangeable: false,
          cashEligible: true,
          bankEnabled: true,
          giveEnabled: true,
          giveSource: "BALANCE",
          isPrimary: !existingPrimary,
          sortOrder: 10,
          metadata: { template: "credit-recognition-v1" },
        },
      });
      const r = await tx.pointTypeDefinition.create({
        data: {
          programId,
          code: "R",
          name: "R-credit",
          unitLabel: "R-credit",
          description:
            "Recognition credit. Owned balance never expires; Give spends owned balance and can be limited by a period quota.",
          color: "#2563eb",
          expiryMode: "NEVER",
          transferable: true,
          redeemable: true,
          exchangeable: false,
          bankEnabled: true,
          giveEnabled: true,
          giveSource: "BALANCE",
          // Governance must set the actual recurring allowance; the template
          // deliberately does not invent a financial policy value.
          allowanceAmount: null,
          allowanceCycleDays: 30,
          sortOrder: 20,
          metadata: { template: "credit-recognition-v1" },
        },
      });
      await tx.pointTransferRule.createMany({
        data: [
          {
            programId,
            sourcePointTypeId: p.id,
            destinationPointTypeId: r.id,
          },
          {
            programId,
            sourcePointTypeId: r.id,
            destinationPointTypeId: r.id,
          },
        ],
      });
      return { pointTypes: [p, r] };
    });
  }

  async removePointType(programId: string, pointTypeId: string) {
    return this.db.$transaction(async (tx) => {
      const pointType = await resolvePointType(tx, programId, { pointTypeId }, false);
      const [
        transactions,
        redemptions,
        exchanges,
        bankTransactions,
        bankCycles,
        allowances,
        nonZeroWallets,
        fundedBanks,
        rewardPrices,
        pointRules,
        campaigns,
        tiers,
        incomingRules,
      ] = await Promise.all([
        tx.customPointTransaction.count({ where: { pointTypeId } }),
        tx.rewardRedemption.count({ where: { pointTypeId } }),
        tx.pointExchangeRequest.count({ where: { pointTypeId } }),
        tx.pointBankTransaction.count({ where: { pointTypeId } }),
        tx.pointBankCycle.count({ where: { pointTypeId } }),
        tx.pointAllowance.count({ where: { pointTypeId } }),
        tx.customPointWallet.count({ where: { pointTypeId, balance: { not: 0 } } }),
        tx.pointBank.count({ where: { pointTypeId, balance: { not: 0 } } }),
        tx.rewardPointPrice.count({ where: { pointTypeId } }),
        tx.pointRule.count({ where: { pointTypeId } }),
        tx.campaign.count({ where: { pointTypeId, deletedAt: null } }),
        tx.tier.count({ where: { pointTypeId } }),
        tx.pointTransferRule.count({
          where: { destinationPointTypeId: pointTypeId, sourcePointTypeId: { not: pointTypeId } },
        }),
      ]);
      const hasBusinessHistory =
        transactions > 0 ||
        redemptions > 0 ||
        exchanges > 0 ||
        bankTransactions > 0 ||
        bankCycles > 0 ||
        allowances > 0 ||
        nonZeroWallets > 0 ||
        fundedBanks > 0 ||
        rewardPrices > 0 ||
        pointRules > 0 ||
        campaigns > 0 ||
        tiers > 0 ||
        incomingRules > 0;
      if (hasBusinessHistory) {
        const archived = await tx.pointTypeDefinition.update({
          where: { id: pointType.id },
          data: {
            isActive: false,
            isPrimary: false,
            showOnMemberProfile: false,
            archivedAt: new Date(),
          },
        });
        if (pointType.isPrimary) {
          const replacement = await tx.pointTypeDefinition.findFirst({
            where: {
              programId,
              id: { not: pointTypeId },
              isActive: true,
              archivedAt: null,
            },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: { id: true },
          });
          if (replacement) {
            await tx.pointTypeDefinition.update({
              where: { id: replacement.id },
              data: { isPrimary: true },
            });
          }
        }
        return { mode: "ARCHIVED" as const, pointType: archived };
      }

      await tx.rewardPointPrice.deleteMany({ where: { pointTypeId } });
      await tx.pointExchangeRate.deleteMany({ where: { pointTypeId } });
      await tx.pointAllowance.deleteMany({ where: { pointTypeId } });
      await tx.pointBankTransaction.deleteMany({ where: { pointTypeId } });
      await tx.pointBankCycle.deleteMany({ where: { pointTypeId } });
      await tx.pointBank.deleteMany({ where: { pointTypeId } });
      await tx.customPointLot.deleteMany({ where: { pointTypeId } });
      await tx.customPointWallet.deleteMany({ where: { pointTypeId } });
      await tx.pointTypeDefinition.delete({ where: { id: pointType.id } });
      if (pointType.isPrimary) {
        const replacement = await tx.pointTypeDefinition.findFirst({
          where: { programId, isActive: true, archivedAt: null },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { id: true },
        });
        if (replacement) {
          await tx.pointTypeDefinition.update({
            where: { id: replacement.id },
            data: { isPrimary: true },
          });
        }
      }
      return { mode: "DELETED" as const, pointType };
    });
  }

  async issueBank(
    programId: string,
    _selector: PointTypeSelector,
    amount: number,
    reason: string,
    actor: LedgerActor,
    idempotencyKey: string,
  ) {
    assertPositiveInteger(amount);
    if (!reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    return this.db.$transaction(async (tx) => {
      const pointTypeId = await centralBankPointTypeId(tx, programId);
      return creditBank(tx, {
        programId,
        pointTypeId,
        amount,
        type: "ISSUANCE",
        reason: reason.trim(),
        actorId: actor.id,
        idempotencyKey,
      });
    });
  }

  /** Correct a mistaken bank entry without ever allowing a negative bank. */
  async correctBank(
    programId: string,
    _selector: PointTypeSelector,
    amount: number,
    reason: string,
    actor: LedgerActor,
    idempotencyKey: string,
  ) {
    assertPositiveInteger(amount);
    if (!reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    return this.db.$transaction(async (tx) => {
      const pointTypeId = await centralBankPointTypeId(tx, programId);
      return debitBank(tx, {
        programId,
        pointTypeId,
        amount,
        type: "CORRECTION",
        reason: reason.trim(),
        actorId: actor.id,
        idempotencyKey,
        countsAsAllocation: false,
      });
    });
  }

  async banks(programId: string) {
    return this.db.$transaction(async (tx) => {
      const pointTypeId = await centralBankPointTypeId(tx, programId);
      const bank = await ensureBank(tx, programId, pointTypeId);
      return [{ pointTypeId, code: "BANK", name: "Cycle bank · total credits", color: null, balance: bank.balance }];
    });
  }

  async verifyIntegrity(programId: string) {
    const [transactions, wallets, banks, bankTransactions] = await Promise.all([
      this.db.customPointTransaction.findMany({
        where: { programId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      this.db.customPointWallet.findMany({ where: { programId } }),
      this.db.pointBank.findMany({ where: { programId } }),
      this.db.pointBankTransaction.findMany({
        where: { programId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);
    const hashIssues: Array<{ transactionId: string; issue: string }> = [];
    const walletIssues: Array<{
      walletId: string;
      memberId: string;
      pointTypeId: string;
      ledgerBalance: number;
      walletBalance: number;
    }> = [];
    const bankIssues: Array<{
      bankId: string;
      pointTypeId: string;
      ledgerBalance: number;
      bankBalance: number;
    }> = [];
    const ledgerTotals = new Map<string, { amount: number; lastBalance: number | null }>();
    let expectedPreviousHash: string | null = null;
    let checkedHashes = 0;
    let legacyUnhashed = 0;

    for (const transaction of transactions) {
      const walletTotal = ledgerTotals.get(transaction.walletId) ?? { amount: 0, lastBalance: null };
      walletTotal.amount += transaction.amount;
      walletTotal.lastBalance = transaction.balanceAfter;
      ledgerTotals.set(transaction.walletId, walletTotal);

      if (!transaction.recordHash) {
        legacyUnhashed += 1;
        continue;
      }
      checkedHashes += 1;
      if (transaction.previousHash !== expectedPreviousHash) {
        hashIssues.push({ transactionId: transaction.id, issue: "PREVIOUS_HASH_MISMATCH" });
      }
      const expectedHash = ledgerHashForTransaction(transaction);
      if (!expectedHash) {
        hashIssues.push({ transactionId: transaction.id, issue: "HASH_VERSION_UNSUPPORTED" });
      } else if (expectedHash !== transaction.recordHash) {
        hashIssues.push({ transactionId: transaction.id, issue: "RECORD_HASH_MISMATCH" });
      }
      expectedPreviousHash = transaction.recordHash;
    }

    for (const wallet of wallets) {
      const total = ledgerTotals.get(wallet.id);
      const ledgerBalance = total?.amount ?? 0;
      const lastBalance = total?.lastBalance ?? 0;
      if (ledgerBalance !== wallet.balance || lastBalance !== wallet.balance) {
        walletIssues.push({
          walletId: wallet.id,
          memberId: wallet.memberId,
          pointTypeId: wallet.pointTypeId,
          ledgerBalance,
          walletBalance: wallet.balance,
        });
      }
    }

    const bankHashIssues: Array<{ transactionId: string; issue: string }> = [];
    let checkedBankHashes = 0;
    let legacyBankUnhashed = 0;
    let expectedBankPreviousHash: string | null = null;
    for (const transaction of bankTransactions) {
      if (!transaction.recordHash || transaction.hashVersion !== 2) {
        legacyBankUnhashed += 1;
        continue;
      }
      checkedBankHashes += 1;
      if (transaction.previousHash !== expectedBankPreviousHash) {
        bankHashIssues.push({ transactionId: transaction.id, issue: "PREVIOUS_HASH_MISMATCH" });
      }
      const expectedHash = bankLedgerHashForTransaction(transaction);
      if (!expectedHash) {
        bankHashIssues.push({ transactionId: transaction.id, issue: "HASH_VERSION_UNSUPPORTED" });
      } else if (expectedHash !== transaction.recordHash) {
        bankHashIssues.push({ transactionId: transaction.id, issue: "RECORD_HASH_MISMATCH" });
      }
      expectedBankPreviousHash = transaction.recordHash;
    }

    const bankTotals = new Map<string, { amount: number; lastBalance: number | null }>();
    for (const transaction of bankTransactions) {
      const bankTotal = bankTotals.get(transaction.bankId) ?? { amount: 0, lastBalance: null };
      bankTotal.amount += transaction.amount;
      bankTotal.lastBalance = transaction.balanceAfter;
      bankTotals.set(transaction.bankId, bankTotal);
    }
    for (const bank of banks) {
      const total = bankTotals.get(bank.id);
      const ledgerBalance = total?.amount ?? 0;
      const lastBalance = total?.lastBalance ?? 0;
      if (ledgerBalance !== bank.balance || lastBalance !== bank.balance) {
        bankIssues.push({
          bankId: bank.id,
          pointTypeId: bank.pointTypeId,
          ledgerBalance,
          bankBalance: bank.balance,
        });
      }
    }

    return {
      checkedAt: new Date().toISOString(),
      checkedTransactions: transactions.length,
      checkedHashes,
      legacyUnhashed,
      hashIssues: hashIssues.slice(0, 100),
      walletIssues: walletIssues.slice(0, 100),
      checkedWallets: wallets.length,
      bankIssues: bankIssues.slice(0, 100),
      checkedBankTransactions: bankTransactions.length,
      checkedBankHashes,
      legacyBankUnhashed,
      bankHashIssues: bankHashIssues.slice(0, 100),
      checkedBanks: banks.length,
      ok: hashIssues.length === 0 && walletIssues.length === 0 && bankHashIssues.length === 0 && bankIssues.length === 0,
    };
  }
  async adjust(
    programId: string,
    memberId: string,
    selector: PointTypeSelector,
    amount: number,
    reason: string,
    actor: LedgerActor,
    idempotencyKey: string,
    explicitExpiry?: Date,
  ) {
    return this.db.$transaction(async (tx) => {
      await lockLedger(tx, programId);
      const priorTransaction = await tx.customPointTransaction.findUnique({
        where: { programId_idempotencyKey: { programId, idempotencyKey } },
      });
      const transaction = await this.adjustWithTransaction(
        tx,
        programId,
        memberId,
        selector,
        amount,
        reason,
        actor,
        idempotencyKey,
        explicitExpiry,
      );
      // The route used to commit the wallet mutation before writing this audit.
      // Check under the ledger lock so a retry repairs an older missing audit
      // while concurrent retries still create only one audit record.
      const existingAudit = await tx.auditLog.findFirst({
        where: {
          programId,
          action: "CREDIT_ADJUSTMENT",
          entityType: "point_wallet",
          entityId: transaction.id,
        },
        select: { id: true },
      });
      if (!existingAudit) {
        let auditActor = actor as Parameters<typeof audit>[1];
        if (
          priorTransaction?.actorId &&
          priorTransaction.actorType &&
          ["ADMIN_USER", "API_KEY", "MEMBER", "SYSTEM"].includes(priorTransaction.actorType)
        ) {
          const originalActor = {
            type: priorTransaction.actorType as Parameters<typeof audit>[1]["type"],
            id: priorTransaction.actorId,
          };
          const originalAdminExists =
            originalActor.type !== "ADMIN_USER" ||
            (await tx.adminUser.findFirst({
              where: { id: originalActor.id, programId },
              select: { id: true },
            }));
          if (originalAdminExists) auditActor = originalActor;
        }
        const diff: Record<string, unknown> = {
          memberId,
          pointTypeId: transaction.pointTypeId,
          amount: transaction.amount,
          beforeBalance: transaction.balanceBefore ?? transaction.balanceAfter - transaction.amount,
          afterBalance: transaction.balanceAfter,
          expiresAt: transaction.expiresAt,
        };
        if (priorTransaction) {
          diff.recoveredBy = { actorType: actor.type, actorId: actor.id };
        }
        await audit(
          programId,
          auditActor,
          "CREDIT_ADJUSTMENT",
          "point_wallet",
          transaction.id,
          diff,
          transaction.reason ?? reason.trim(),
          tx,
        );
      }
      return transaction;
    });
  }

  async adjustWithTransaction(
    tx: Prisma.TransactionClient,
    programId: string,
    memberId: string,
    selector: PointTypeSelector,
    amount: number,
    reason: string,
    actor: LedgerActor,
    idempotencyKey: string,
    explicitExpiry?: Date,
  ) {
    await lockLedger(tx, programId);
    if (!Number.isInteger(amount) || amount === 0)
      throw new LoyaltyError("POINT_AMOUNT_INVALID", 400);
    if (!reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    const [pointType, member] = await Promise.all([
      resolvePointType(tx, programId, selector),
      tx.member.findFirst({
        where: { id: memberId, programId, deletedAt: null, status: "ACTIVE" },
      }),
    ]);
    if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
    if (pointType.code !== "P" && pointType.code !== "R")
      throw new LoyaltyError("ONLY_P_AND_R_CREDITS_SUPPORTED", 409);
    if (!pointType.allowManualAdjustment)
      throw new LoyaltyError("POINT_MANUAL_ADJUSTMENT_DISABLED", 409);

    if (amount > 0) {
      if (pointType.bankEnabled) {
        await debitBank(tx, {
          programId,
          pointTypeId: pointType.id,
          amount,
          type: "ALLOCATION",
          reason: reason.trim(),
          actorId: actor.id,
          idempotencyKey: `${idempotencyKey}:bank`,
        });
      }
      return creditWallet(tx, {
        memberId,
        programId,
        pointType,
        amount,
        action: "ADJUSTMENT",
        source: `admin:${actor.id}`,
        reason: reason.trim(),
        actor,
        idempotencyKey,
        explicitExpiry,
      });
    }

    const result = await debitWallet(tx, {
      memberId,
      programId,
      pointType,
      amount: Math.abs(amount),
      action: "ADJUSTMENT",
      source: `admin:${actor.id}`,
      reason: reason.trim(),
      actor,
      idempotencyKey,
    });
    return result.transaction;
  }

  async give(
    memberId: string,
    programId: string,
    input: {
      sourcePointTypeId: string;
      destinationPointTypeId: string;
      sourceBatchId?: string;
      recipients: { memberId: string; amount: number; message?: string }[];
      fundingSource?: "BALANCE" | "ALLOWANCE";
      message?: string;
      category?: string;
      categoryId?: string;
      idempotencyKey: string;
    },
  ) {
    const requestSnapshot = {
      version: 1,
      sourcePointTypeId: input.sourcePointTypeId,
      destinationPointTypeId: input.destinationPointTypeId,
      recipients: input.recipients.map((recipient) => ({
        memberId: recipient.memberId,
        amount: recipient.amount,
        message: recipient.message ?? null,
      })),
      message: input.message ?? null,
      category: input.category ?? null,
      categoryId: input.categoryId ?? null,
      fundingSource: input.fundingSource ?? null,
      ...(input.sourceBatchId ? { sourceBatchId: input.sourceBatchId } : {}),
    };
    return this.db.$transaction(async (tx) => {
      // Serialize retries and quota creation with the wallet ledger. An identical
      // concurrent request must not consume its period limit twice.
      await lockLedger(tx, programId);
      const prefixed = await tx.customPointTransaction.findMany({
        where: {
          programId,
          idempotencyKey: { startsWith: `${input.idempotencyKey}:` },
        },
      });
      const indexed = prefixed.flatMap((transaction) => {
        const suffix = transaction.idempotencyKey.slice(`${input.idempotencyKey}:`.length);
        const match = /^(0|[1-9]\d*):(out|in)$/.exec(suffix);
        return match
          ? [{ transaction, index: Number(match[1]), side: match[2] as "out" | "in" }]
          : [];
      }).sort((left, right) => left.index - right.index || (left.side === right.side ? 0 : left.side === "out" ? -1 : 1));
      const existing = indexed.map((entry) => entry.transaction);
      if (existing.length > 0) {
        const metadataOf = (transaction: CustomPointTransaction) =>
          transaction.metadata && typeof transaction.metadata === "object" && !Array.isArray(transaction.metadata)
            ? transaction.metadata as Record<string, unknown>
            : {};
        const firstOut = existing.find((transaction) => transaction.idempotencyKey === `${input.idempotencyKey}:0:out`);
        const savedSnapshot = firstOut ? metadataOf(firstOut).giveRequestSnapshot : undefined;
        const snapshotMatches = savedSnapshot === undefined ? input.sourceBatchId === undefined : canonicalJson(savedSnapshot) === canonicalJson(requestSnapshot);
        const rowsMatch = existing.length === input.recipients.length * 2 && input.recipients.every((recipient, index) => {
          const out = existing[index * 2];
          const incoming = existing[index * 2 + 1];
          if (!out || !incoming ||
            out.idempotencyKey !== `${input.idempotencyKey}:${String(index)}:out` ||
            incoming.idempotencyKey !== `${input.idempotencyKey}:${String(index)}:in` ||
            !["GIVE_OUT", "GIVE_ALLOWANCE_OUT"].includes(out.action) || incoming.action !== "GIVE_IN" ||
            out.memberId !== memberId || incoming.memberId !== recipient.memberId ||
            out.counterpartyMemberId !== recipient.memberId || incoming.counterpartyMemberId !== memberId) return false;
          const outMetadata = metadataOf(out);
          const inMetadata = metadataOf(incoming);
          const sourceAmount = Number(outMetadata.sourceAmount ?? outMetadata.allowanceSpent ?? Math.abs(out.amount));
          const destinationAmount = Number(outMetadata.destinationAmount ?? inMetadata.destinationAmount ?? Math.abs(incoming.amount));
          const incomingSourceAmount = Number(inMetadata.sourceAmount ?? inMetadata.allowanceSpent ?? sourceAmount);
          const incomingDestinationAmount = Number(inMetadata.destinationAmount ?? incoming.amount);
          const effectiveMessage = recipient.message?.trim() || input.message?.trim() || null;
          const fundingSourceMatches = input.fundingSource === undefined ||
            ((outMetadata.fundingSource === undefined || outMetadata.fundingSource === input.fundingSource) &&
              (inMetadata.fundingSource === undefined || inMetadata.fundingSource === input.fundingSource));
          return out.pointTypeId === input.sourcePointTypeId &&
            incoming.pointTypeId === input.destinationPointTypeId &&
            out.destinationPointTypeId === input.destinationPointTypeId &&
            incoming.sourcePointTypeId === input.sourcePointTypeId &&
            Number.isFinite(sourceAmount) && sourceAmount === recipient.amount &&
            Number.isFinite(destinationAmount) && destinationAmount === incoming.amount &&
            incomingSourceAmount === recipient.amount && incomingDestinationAmount === destinationAmount &&
            (out.message ?? null) === effectiveMessage && (incoming.message ?? null) === effectiveMessage &&
            (out.category ?? null) === (input.category ?? null) &&
            (incoming.category ?? null) === (input.category ?? null) &&
            (out.categoryId ?? null) === (input.categoryId ?? null) &&
            (incoming.categoryId ?? null) === (input.categoryId ?? null) &&
            fundingSourceMatches;
        });
        if (!firstOut || !snapshotMatches || !rowsMatch)
          throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        return { transactions: existing, idempotent: true };
      }

      // Replays must recover their committed result even if an administrator
      // has since deactivated the category. Validate only a new transfer.
      if (input.categoryId && !await tx.creditCategory.findFirst({ where: { id: input.categoryId, programId, isActive: true }, select: { id: true } })) {
        throw new LoyaltyError("POINT_CATEGORY_NOT_FOUND", 404);
      }

      const [sourceType, destinationType, giver, rule] = await Promise.all([
        resolvePointType(tx, programId, { pointTypeId: input.sourcePointTypeId }),
        resolvePointType(tx, programId, { pointTypeId: input.destinationPointTypeId }),
        tx.member.findFirst({
          where: { id: memberId, programId, deletedAt: null, status: "ACTIVE" },
        }),
        tx.pointTransferRule.findFirst({
          where: {
            programId,
            sourcePointTypeId: input.sourcePointTypeId,
            destinationPointTypeId: input.destinationPointTypeId,
            isActive: true,
          },
        }),
      ]);
      if (!giver) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
      if (!sourceType.giveEnabled || !sourceType.transferable)
        throw new LoyaltyError("POINT_GIVE_DISABLED", 409);
      if (!rule || !["P", "R"].includes(sourceType.code) || destinationType.code !== "R" || rule.sourceAmount !== 1 || rule.destinationAmount !== 1) throw new LoyaltyError("POINT_TRANSFER_NOT_ALLOWED", 422);
      const fundingSource = "BALANCE";
      if (input.fundingSource && input.fundingSource !== fundingSource) {
        throw new LoyaltyError("POINT_GIVE_FUNDING_SOURCE_NOT_ALLOWED", 422);
      }
      if (input.recipients.length === 0 || input.recipients.length > sourceType.maxRecipients)
        throw new LoyaltyError("POINT_RECIPIENT_LIMIT", 400);
      if (!sourceType.allowMultiRecipient && input.recipients.length > 1)
        throw new LoyaltyError("POINT_MULTI_RECIPIENT_DISABLED", 422);
      const hasSharedMessage = Boolean(input.message?.trim());
      const allRecipientsHaveMessage = input.recipients.every((recipient) =>
        Boolean(recipient.message?.trim()),
      );
      if (!hasSharedMessage && !allRecipientsHaveMessage)
        throw new LoyaltyError("POINT_GIVE_MESSAGE_REQUIRED", 400);

      const recipientIds = input.recipients.map((recipient) => recipient.memberId);
      if (new Set(recipientIds).size !== recipientIds.length)
        throw new LoyaltyError("POINT_DUPLICATE_RECIPIENT", 400);
      if (recipientIds.includes(memberId)) throw new LoyaltyError("POINT_SELF_GIVE_FORBIDDEN", 422);
      const recipients = await tx.member.findMany({
        where: {
          id: { in: recipientIds },
          programId,
          deletedAt: null,
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (recipients.length !== recipientIds.length)
        throw new LoyaltyError("POINT_RECIPIENT_NOT_FOUND", 404);

      const sourceTotal = input.recipients.reduce((sum, recipient) => {
        assertPositiveInteger(recipient.amount);
        if (recipient.amount % rule.sourceAmount !== 0)
          throw new LoyaltyError("POINT_TRANSFER_RATIO_INVALID", 422);
        return sum + recipient.amount;
      }, 0);

      let selectedLotIds: string[] | undefined;
      if (input.sourceBatchId !== undefined) {
        if (sourceType.code !== "P") throw new LoyaltyError("POINT_BATCH_SELECTION_NOT_ALLOWED", 422);
        const split = input.sourceBatchId.indexOf(":");
        const grantTransactionId = input.sourceBatchId.slice(0, split);
        const expiresAt = new Date(input.sourceBatchId.slice(split + 1));
        if (split < 1 || !Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) throw new LoyaltyError("POINT_BATCH_NOT_AVAILABLE", 422);
        const selectedLots = await tx.customPointLot.findMany({where:{programId,pointTypeId:sourceType.id,wallet:{memberId,programId},grantTransactionId,expiresAt,remainingAmount:{gt:0}},select:{id:true,remainingAmount:true}});
        if (!selectedLots.length) throw new LoyaltyError("POINT_BATCH_NOT_AVAILABLE", 422);
        if (selectedLots.reduce((sum,lot)=>sum+lot.remainingAmount,0) < sourceTotal) throw new LoyaltyError("POINT_BATCH_INSUFFICIENT", 422);
        selectedLotIds = selectedLots.map(lot=>lot.id);
      }

      const policy = await programBook(tx, programId);
      const yearlyGiveCap = sourceType.code === "P" ? policy.yearlyGiveCapP : policy.yearlyGiveCapR;
      if (yearlyGiveCap != null) {
        const year = localDate(new Date(), policy.timezone).slice(0, 4);
        const given = await tx.customPointTransaction.findMany({
          where: { programId, memberId, pointTypeId: sourceType.id, action: { in: ["GIVE_OUT", "GIVE_ALLOWANCE_OUT"] }, createdAt: { gte: businessDayStart(`${year}-01-01`, policy.timezone), lt: businessDayStart(`${Number(year)+1}-01-01`, policy.timezone) } },
          select: { action: true, amount: true, metadata: true },
        });
        const total = given.reduce((sum, entry) => sum + (entry.action === "GIVE_OUT" ? Math.abs(entry.amount) : Number((entry.metadata as Record<string, unknown> | null)?.allowanceSpent ?? 0)), 0);
        if (total + sourceTotal > yearlyGiveCap) throw new LoyaltyError("POINT_YEARLY_GIVE_LIMIT_EXCEEDED", 422);
      }

      let allowance: Awaited<ReturnType<typeof activeAllowance>> | undefined;
      if (sourceType.allowanceAmount != null) {
        // A zero policy cap blocks Give even if an older period still has
        // unused allowance (including carried-over allowance).
        if (sourceType.allowanceAmount === 0) throw new LoyaltyError("POINT_ALLOWANCE_INSUFFICIENT", 422);
        allowance = await activeAllowance(tx, memberId, sourceType);
        const changed = await tx.pointAllowance.updateMany({
          where: { id: allowance.id, remaining: { gte: sourceTotal } },
          data: { remaining: { decrement: sourceTotal } },
        });
        if (changed.count !== 1) throw new LoyaltyError("POINT_ALLOWANCE_INSUFFICIENT", 422);

      }

      const transactions: CustomPointTransaction[] = [];
      for (const [index, recipient] of input.recipients.entries()) {
        if (sourceType.pairLimit != null) {
          const since = new Date(Date.now() - sourceType.pairLimitPeriodDays * DAY_MS);
          const previousPairEntries = await tx.customPointTransaction.findMany({
            where: {
              memberId,
              pointTypeId: sourceType.id,
              counterpartyMemberId: recipient.memberId,
              action: { in: ["GIVE_OUT", "GIVE_ALLOWANCE_OUT"] },
              createdAt: { gte: since },
            },
            select: { action: true, amount: true, metadata: true },
          });
          const previousPairTotal = previousPairEntries.reduce((sum, entry) => {
            if (entry.action === "GIVE_OUT") return sum + Math.abs(entry.amount);
            const metadata =
              entry.metadata && typeof entry.metadata === "object" && !Array.isArray(entry.metadata)
                ? (entry.metadata as Record<string, unknown>)
                : {};
            return sum + Number(metadata.allowanceSpent ?? 0);
          }, 0);
          if (previousPairTotal + recipient.amount > sourceType.pairLimit)
            throw new LoyaltyError("POINT_PAIR_LIMIT_EXCEEDED", 422);
        }

        const recipientMessage = recipient.message?.trim();
        const message = recipientMessage ? recipientMessage : input.message?.trim();
        const destinationAmount = (recipient.amount / rule.sourceAmount) * rule.destinationAmount;
        const outKey = `${input.idempotencyKey}:${String(index)}:out`;
        const inKey = `${input.idempotencyKey}:${String(index)}:in`;
        {
          const debit = await debitWallet(tx, {
            memberId,
            programId,
            pointType: sourceType,
            amount: recipient.amount,
            action: "GIVE_OUT",
            lotIds: selectedLotIds,
            source: "member:give",
            idempotencyKey: outKey,
            message,
            category: input.category,
            categoryId: input.categoryId,
            counterpartyMemberId: recipient.memberId,
            sourcePointTypeId: sourceType.id,
            destinationPointTypeId: destinationType.id,
            actor: { type: "MEMBER", id: memberId },
            metadata: {
              fundingSource,
              ...(input.sourceBatchId ? { sourceBatchId: input.sourceBatchId } : {}),
              sourceAmount: recipient.amount,
              destinationAmount,
              ...(allowance ? { allowanceId: allowance.id, allowanceSpent: recipient.amount } : {}),
              ...(index === 0 ? { giveRequestSnapshot: requestSnapshot } : {}),
            },
          });
          transactions.push(debit.transaction);
        }
        transactions.push(
          await creditWallet(tx, {
            memberId: recipient.memberId,
            programId,
            pointType: destinationType,
            amount: destinationAmount,
            action: "GIVE_IN",
            source: "member:give",
            idempotencyKey: inKey,
            message,
            category: input.category,
            categoryId: input.categoryId,
            counterpartyMemberId: memberId,
            sourcePointTypeId: sourceType.id,
            destinationPointTypeId: destinationType.id,
            actor: { type: "MEMBER", id: memberId },
            metadata: { fundingSource, sourceAmount: recipient.amount, destinationAmount, ...(allowance ? { allowanceId: allowance.id, allowanceSpent: recipient.amount } : {}) },
          }),
        );
      }
      await audit(programId, { type: "MEMBER", id: memberId }, "CREDIT_GIVE", "point_transfer", transactions[0]?.id ?? null, {
        memberId, sourcePointTypeId: sourceType.id, destinationPointTypeId: destinationType.id,
        amount: sourceTotal,
        ...(input.sourceBatchId ? { sourceBatchId: input.sourceBatchId } : {}),
        recipients: input.recipients.map((recipient) => ({ memberId: recipient.memberId, amount: recipient.amount, message: recipient.message ?? input.message ?? null })),
        transactionIds: transactions.map((entry) => entry.id),
        balances: auditedWalletBalances(transactions),
      }, input.message ?? "Peer recognition", tx);
      return { transactions, idempotent: false };
    });
  }

  async history(
    programId: string,
    input: {
      memberId?: string;
      pointTypeId?: string;
      action?: string;
      actions?: string[];
      direction?: "increase" | "decrease";
      counterpartyMemberId?: string;
      categoryId?: string;
      memberIds?: string[];
      minAmount?: number;
      maxAmount?: number;
      from?: Date;
      to?: Date;
      page?: number;
      pageSize?: number;
    },
  ) {
    const page = input.page ?? 1;
    const pageSize = input.pageSize ?? 20;
    const where: Prisma.CustomPointTransactionWhereInput = {
      programId,
      ...(input.minAmount !== undefined || input.maxAmount !== undefined ? {
        AND: [{ OR: [
          { amount: { gte: input.minAmount ?? 0, lte: input.maxAmount ?? 2147483647 } },
          { amount: { gte: -(input.maxAmount ?? 2147483647), lte: -(input.minAmount ?? 0) } },
        ] }],
      } : {}),
      ...(input.memberId ? { memberId: input.memberId } : {}),
      ...(input.memberIds ? { memberId: { in: input.memberIds } } : {}),
      ...(input.pointTypeId ? { pointTypeId: input.pointTypeId } : {}),
      ...(input.actions?.length ? { action: { in: input.actions } } : input.action ? { action: input.action } : {}),
      ...(input.direction === "increase" ? { amount: { gt: 0 } } : {}),
      ...(input.direction === "decrease"
        ? { OR: [{ amount: { lt: 0 } }, { action: "GIVE_ALLOWANCE_OUT" }] }
        : {}),
      ...(input.counterpartyMemberId ? { counterpartyMemberId: input.counterpartyMemberId } : {}),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
      ...(input.from !== undefined || input.to !== undefined
        ? {
            createdAt: {
              ...(input.from ? { gte: input.from } : {}),
              ...(input.to ? { lte: input.to } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.db.customPointTransaction.findMany({
        where,
        include: {
          pointType: {
            select: { id: true, code: true, name: true, unitLabel: true, color: true },
          },
          counterparty: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          member: { select: { id: true, firstName: true, lastName: true, email: true } },
          categoryRef: { select: { id: true, name: true } },
          exchangeRequest: {
            select: { id: true, documentNumber: true, payoutType: true, valueMinor: true, currency: true, payoutMechanism: true, status: true },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.customPointTransaction.count({ where }),
    ]);
    const campaignIds = [
      ...new Set(
        items
          .map((item) => /^campaign:(.+)$/.exec(item.source)?.[1])
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const campaigns = campaignIds.length
      ? await this.db.campaign.findMany({
          where: { programId, id: { in: campaignIds } },
          select: { id: true, name: true },
        })
      : [];
    const campaignNames = new Map(campaigns.map((campaign) => [campaign.id, campaign.name]));
    return {
      items: items.map((item) => {
        const campaignId = /^campaign:(.+)$/.exec(item.source)?.[1];
        const sourceLabel = campaignId ? campaignNames.get(campaignId) : undefined;
        return sourceLabel ? { ...item, sourceLabel } : item;
      }),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async createExchangeRate(
    programId: string,
    selector: PointTypeSelector,
    input: {
      valueMinorPerPoint: number;
      voucherValueMinor: number;
      creditCost: number;
      replacesRateId?: string;
      currency: string;
      payoutMechanism: string;
      payoutType: "CASH" | "NON_CASH";
      minPoints: number;
      maxPoints?: number;
      periodLimitPoints?: number;
      periodDays: number;
      expiresAt?: Date | null;
    },
  ) {
    return this.db.$transaction(async (tx) => {
      const pointType = await resolvePointType(tx, programId, selector);
      if (!pointType.exchangeable) throw new LoyaltyError("POINT_EXCHANGE_DISABLED", 409);
      if (input.payoutType === "CASH" && !pointType.cashEligible)
        throw new LoyaltyError("POINT_CASH_EXCHANGE_DISABLED", 409);
      assertPositiveInteger(input.voucherValueMinor);
      assertPositiveInteger(input.creditCost);
      if (input.replacesRateId) {
        const previous = await tx.pointExchangeRate.findFirst({ where: { id: input.replacesRateId, programId } });
        if (!previous) throw new LoyaltyError("POINT_EXCHANGE_RATE_NOT_FOUND", 404);
        await tx.pointExchangeRate.update({ where: { id: previous.id }, data: { isActive: false } });
      }
      const latest = await tx.pointExchangeRate.findFirst({
        where: { programId, pointTypeId: pointType.id },
        orderBy: { version: "desc" },
      });
      await tx.pointExchangeRate.updateMany({
        where: {
          programId,
          pointTypeId: pointType.id,
          payoutType: input.payoutType,
          payoutMechanism: input.payoutMechanism,
          isActive: true,
        },
        data: { isActive: false },
      });
      return tx.pointExchangeRate.create({
        data: {
          programId,
          pointTypeId: pointType.id,
          version: (latest?.version ?? 0) + 1,
          valueMinorPerPoint: Math.max(1, Math.round(input.voucherValueMinor / input.creditCost)),
          voucherValueMinor: input.voucherValueMinor,
          creditCost: input.creditCost,
          currency: input.currency.toUpperCase(),
          payoutMechanism: input.payoutMechanism,
          payoutType: input.payoutType,
          minPoints: input.creditCost,
          maxPoints: input.creditCost,
          periodLimitPoints: input.periodLimitPoints,
          periodDays: input.periodDays,
          expiresAt: input.expiresAt,
        },
        include: { pointType: true },
      });
    });
  }

  async exchangeRates(programId: string, activeOnly = true) {
    return this.db.pointExchangeRate.findMany({
      where: {
        programId,
        ...(activeOnly ? {
          isActive: true,
          creditCost: { gt: 0 },
          voucherValueMinor: { gt: 0 },
          pointType: { isActive: true, archivedAt: null },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        } : {}),
      },
      include: { pointType: true },
      orderBy: [{ pointType: { sortOrder: "asc" } }, { version: "desc" }],
    });
  }

  async exchange(
    memberId: string,
    programId: string,
    input: {
      pointTypeId: string;
      exchangeRateId?: string;
      amount: number;
      payoutType: "CASH" | "NON_CASH";
      idempotencyKey: string;
    },
  ) {
    assertPositiveInteger(input.amount);
    return this.db.$transaction(async (tx) => {
      const existing = await tx.pointExchangeRequest.findUnique({
        where: {
          programId_idempotencyKey: {
            programId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existing) {
        if (
          existing.memberId !== memberId ||
          existing.pointTypeId !== input.pointTypeId ||
          existing.amount !== input.amount ||
          existing.payoutType !== input.payoutType ||
          (input.exchangeRateId !== undefined && existing.exchangeRateId !== input.exchangeRateId)
        )
          throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        return { request: existing, idempotent: true };
      }
      const pointType = await resolvePointType(tx, programId, {
        pointTypeId: input.pointTypeId,
      });
      if (!pointType.exchangeable) throw new LoyaltyError("POINT_EXCHANGE_DISABLED", 409);
      if (input.payoutType === "CASH" && !pointType.cashEligible)
        throw new LoyaltyError("POINT_CASH_EXCHANGE_DISABLED", 422);
      const rate = await tx.pointExchangeRate.findFirst({
        where: {
          programId,
          ...(input.exchangeRateId ? { id: input.exchangeRateId } : {}),
          pointTypeId: pointType.id,
          payoutType: input.payoutType,
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { version: "desc" },
      });
      if (!rate) throw new LoyaltyError("POINT_EXCHANGE_RATE_NOT_FOUND", 404);
      if (!rate.creditCost || !rate.voucherValueMinor) throw new LoyaltyError("VOUCHER_POLICY_REQUIRED", 409);
      if (input.amount !== rate.creditCost) throw new LoyaltyError("VOUCHER_CREDIT_COST_MISMATCH", 422);
      if (input.amount < rate.minPoints || (rate.maxPoints && input.amount > rate.maxPoints))
        throw new LoyaltyError("POINT_EXCHANGE_AMOUNT_OUT_OF_RANGE", 422);
      if (rate.periodLimitPoints != null) {
        const since = new Date(Date.now() - rate.periodDays * DAY_MS);
        const used = await tx.pointExchangeRequest.aggregate({
          where: {
            memberId,
            pointTypeId: pointType.id,
            payoutType: input.payoutType,
            requestedAt: { gte: since },
            status: { notIn: ["CANCELLED", "REJECTED"] },
          },
          _sum: { amount: true },
        });
        if ((used._sum.amount ?? 0) + input.amount > rate.periodLimitPoints)
          throw new LoyaltyError("POINT_EXCHANGE_PERIOD_LIMIT", 422);
      }
      const request = await tx.pointExchangeRequest.create({
        data: {
          programId,
          documentNumber: exchangeDocumentNumber(),
          memberId,
          pointTypeId: pointType.id,
          amount: input.amount,
          valueMinor: rate.voucherValueMinor ?? input.amount * rate.valueMinorPerPoint,
          currency: rate.currency,
          payoutMechanism: rate.payoutMechanism,
          payoutType: input.payoutType,
          exchangeRateId: rate.id,
          idempotencyKey: input.idempotencyKey,
        },
      });
      const debit = await debitWallet(tx, {
        memberId,
        programId,
        pointType,
        amount: input.amount,
        action: "EXCHANGE",
        source: "member:exchange",
        reason: formatPointExchangeReason(request),
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        exchangeRateId: rate.id,
        exchangeRequestId: request.id,
        actor: { type: "MEMBER", id: memberId },
        metadata: {
          documentNumber: request.documentNumber,
          valueMinor: request.valueMinor,
          currency: request.currency,
          payoutType: request.payoutType,
        },
      });
      const completed = await tx.pointExchangeRequest.update({ where: { id: request.id }, data: { status: "COMPLETED", completedAt: new Date(), completedBy: "system:exchange", completionReference: request.documentNumber } });
      return { request: completed, transaction: debit.transaction, idempotent: false };
    });
  }

  async exchangeRequests(
    programId: string,
    input: {
      status?: PointExchangeStatus;
      memberId?: string;
      page?: number;
      pageSize?: number;
      /** Only authenticated admin callers may request internal workflow history. */
      includeApprovalDetails?: boolean;
    },
  ) {
    const page = input.page ?? 1;
    const pageSize = input.pageSize ?? 50;
    const where = {
      programId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.memberId ? { memberId: input.memberId } : {}),
    };
    const [items, total] = await Promise.all([
      this.db.pointExchangeRequest.findMany({
        where,
        include: {
          pointType: { select: { id: true, code: true, name: true, unitLabel: true } },
          member: { select: { id: true, firstName: true, lastName: true, email: true } },
          exchangeRate: true,
          approvalRequest: {
            select: {
              id: true,
              status: true,
              currentStepOrder: true,
              resolvedAt: true,
              resolutionComment: true,
            },
          },
        },
        orderBy: { requestedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.pointExchangeRequest.count({ where }),
    ]);
    const pagination = { total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
    if (!input.includeApprovalDetails) return { items, ...pagination };

    const approvalIds = [...new Set(items.flatMap((item) =>
      item.approvalRequest ? [item.approvalRequest.id] : [],
    ))];
    const actorIds = [...new Set(items.flatMap((item) =>
      [item.approvedBy, item.completedBy].filter((id): id is string => Boolean(id)),
    ))];
    const [approvalRequests, actors] = await Promise.all([
      approvalIds.length ? this.db.approvalRequest.findMany({
        where: { programId, id: { in: approvalIds } },
        select: {
          id: true,
          requestedAt: true,
          workflowSnapshot: true,
          workflow: { select: { name: true } },
          steps: {
            orderBy: { stepOrder: "asc" },
            select: {
              id: true,
              stepOrder: true,
              name: true,
              approvalMode: true,
              requiredApprovalCount: true,
              status: true,
              openedAt: true,
              completedAt: true,
              assigneesSnapshot: true,
              decisions: {
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  decision: true,
                  comment: true,
                  createdAt: true,
                  approver: { select: { id: true, name: true, email: true, role: true } },
                },
              },
            },
          },
        },
      }) : [],
      actorIds.length ? this.db.adminUser.findMany({
        where: { programId, id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      }) : [],
    ]);
    const approvalsById = new Map(approvalRequests.map((approval) => {
      const snapshot = approval.workflowSnapshot;
      const savedName = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
        ? snapshot.name : undefined;
      return [approval.id, {
        workflowName: typeof savedName === "string" ? savedName : approval.workflow.name,
        requestedAt: approval.requestedAt,
        steps: approval.steps.map((step) => ({
          ...step,
          assigneesSnapshot: Array.isArray(step.assigneesSnapshot)
            ? step.assigneesSnapshot.flatMap((value) => {
                if (!value || typeof value !== "object" || Array.isArray(value)
                  || typeof value.adminId !== "string") return [];
                return [{
                  adminId: value.adminId,
                  name: typeof value.name === "string" ? value.name : "",
                  email: typeof value.email === "string" ? value.email : "",
                  role: typeof value.role === "string" ? value.role : "",
                }];
              })
            : [],
        })),
      }] as const;
    }));
    const actorsById = new Map(actors.map((actor) => [actor.id, actor]));
    return {
      items: items.map((item) => ({
        ...item,
        approvedByAdmin: item.approvedBy ? actorsById.get(item.approvedBy) ?? null : null,
        completedByAdmin: item.completedBy ? actorsById.get(item.completedBy) ?? null : null,
        approvalRequest: item.approvalRequest ? {
          ...item.approvalRequest,
          ...approvalsById.get(item.approvalRequest.id),
        } : null,
      })),
      ...pagination,
    };
  }

  async updateExchangeRequest(
    programId: string,
    requestId: string,
    status: "APPROVED" | "COMPLETED" | "CANCELLED" | "REJECTED",
    actor: LedgerActor,
    details: { note?: string; reference?: string; reason?: string } = {},
  ) {
    return this.db.$transaction((tx) =>
      this.updateExchangeRequestWithTransaction(tx, programId, requestId, status, actor, details),
    );
  }

  async updateExchangeRequestWithTransaction(
    tx: Tx,
    programId: string,
    requestId: string,
    status: "APPROVED" | "COMPLETED" | "CANCELLED" | "REJECTED",
    actor: LedgerActor,
    details: { note?: string; reference?: string; reason?: string } = {},
  ) {
      const request = await tx.pointExchangeRequest.findFirst({
        where: { id: requestId, programId },
        include: { pointType: true, transaction: true },
      });
      if (!request) throw new LoyaltyError("POINT_EXCHANGE_REQUEST_NOT_FOUND", 404);
      const transitions: Record<string, string[]> = {
        PENDING: ["APPROVED", "CANCELLED", "REJECTED"],
        APPROVED: ["COMPLETED", "CANCELLED"],
        COMPLETED: [],
        CANCELLED: [],
        REJECTED: [],
      };
      if (!transitions[request.status]?.includes(status))
        throw new LoyaltyError("POINT_EXCHANGE_STATUS_INVALID", 409);
      if ((status === "CANCELLED" || status === "REJECTED") && !details.reason?.trim())
        throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
      if (status === "COMPLETED" && !details.reference?.trim())
        throw new LoyaltyError("POINT_EXCHANGE_COMPLETION_REFERENCE_REQUIRED", 400);

      if (status === "CANCELLED" || status === "REJECTED") {
        const consumedLots =
          request.transaction?.metadata &&
          typeof request.transaction.metadata === "object" &&
          !Array.isArray(request.transaction.metadata) &&
          Array.isArray((request.transaction.metadata as Record<string, unknown>).consumedLots)
            ? ((request.transaction.metadata as Record<string, unknown>).consumedLots as {
                amount: number;
                expiresAt: string | null;
              }[])
            : [];
        await creditWallet(tx, {
          memberId: request.memberId,
          programId,
          pointType: request.pointType,
          amount: request.amount,
          action: "REVERSAL",
          source: "admin:exchange-cancel",
          idempotencyKey: `exchange-refund:${request.id}`,
          reason: details.reason?.trim(),
          actor,
          exchangeRateId: request.exchangeRateId,
          restoredLots:
            consumedLots.length > 0
              ? consumedLots.map((lot) => ({
                  amount: lot.amount,
                  expiresAt: lot.expiresAt ? new Date(lot.expiresAt) : null,
                }))
              : undefined,
          metadata: { exchangeRequestId: request.id },
        });
      }
      return tx.pointExchangeRequest.update({
        where: { id: request.id },
        data: {
          status,
          approvedAt: status === "APPROVED" ? new Date() : request.approvedAt,
          approvedBy: status === "APPROVED" ? actor.id : request.approvedBy,
          approvalNote: status === "APPROVED" ? details.note?.trim() : request.approvalNote,
          completedAt: status === "COMPLETED" ? new Date() : request.completedAt,
          completedBy: status === "COMPLETED" ? actor.id : request.completedBy,
          completionReference:
            status === "COMPLETED" ? details.reference?.trim() : request.completionReference,
          completionNote: status === "COMPLETED" ? details.note?.trim() : request.completionNote,
          cancelledAt:
            status === "CANCELLED" || status === "REJECTED" ? new Date() : request.cancelledAt,
          cancelledBy:
            status === "CANCELLED" || status === "REJECTED" ? actor.id : request.cancelledBy,
          cancellationReason:
            status === "CANCELLED" || status === "REJECTED"
              ? details.reason?.trim()
              : request.cancellationReason,
        },
      });
  }

  async redeemReward(
    rewardId: string,
    memberId: string,
    programId: string,
    payment: string | { pointTypeId: string; amount: number }[],
    idempotencyKey: string,
    expectedCreditValueVersionId?: string,
  ) {
    const requested = typeof payment === "string" ? payment : [...payment].sort((a, b) => a.pointTypeId.localeCompare(b.pointTypeId));
    if (Array.isArray(requested)) {
      if (!requested.length || requested.length > 2 || new Set(requested.map((item) => item.pointTypeId)).size !== requested.length) throw new LoyaltyError("REWARD_PAYMENT_INVALID", 400);
      for (const item of requested) assertPositiveInteger(item.amount, "REWARD_PAYMENT_INVALID");
    }
    return this.db.$transaction(async (tx) => {
      await lockLedger(tx, programId);
      const existing = await tx.customPointTransaction.findUnique({ where: { programId_idempotencyKey: { programId, idempotencyKey } } });
      if (existing) {
        if (existing.memberId !== memberId || existing.action !== "REDEEM" || existing.source !== `reward:${rewardId}`) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        const redemption = await tx.rewardRedemption.findUnique({ where: { pointTransactionId: existing.id }, include: { approvalRequest: true, payments: true } });
        if (!redemption) throw new LoyaltyError("REWARD_REDEMPTION_NOT_FOUND", 409);
        const saved = (redemption.metadata as Record<string, unknown> | null)?.requestedPayment;
        const signature = (value: unknown) => typeof value === "string" ? value : Array.isArray(value)
          ? JSON.stringify(value.map((entry) => { const item = entry as Record<string, unknown>; return [String(item.pointTypeId), Number(item.amount)] as [string, number]; }).sort((a,b) => a[0].localeCompare(b[0]))) : null;
        const same = saved !== undefined ? signature(saved) === signature(requested)
          : typeof requested === "string" ? existing.pointTypeId === requested
          : requested.length === 1 && requested[0]!.pointTypeId === existing.pointTypeId && requested[0]!.amount === Math.abs(existing.amount);
        if (expectedCreditValueVersionId && redemption.creditValueVersionId !== expectedCreditValueVersionId) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        if (!same) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        const paymentTransactions = redemption.payments.length ? await tx.customPointTransaction.findMany({
          where: { programId, memberId, id: { in: redemption.payments.map((entry) => entry.transactionId) } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }) : [existing];
        return { transaction: existing, transactions: paymentTransactions, redemption: { ...redemption, cashValueMinor: redemption.cashValueMinor == null ? null : Number(redemption.cashValueMinor) }, approvalRequest: redemption.approvalRequest ?? null, idempotent: true };
      }
      const [reward, member, policy, value] = await Promise.all([
        tx.reward.findFirst({ where: { id: rewardId, programId, deletedAt: null }, include: { pointPrices: true } }),
        tx.member.findFirst({ where: { id: memberId, programId, deletedAt: null, status: "ACTIVE" } }),
        programBook(tx, programId), currentCreditValue(tx, programId),
      ]);
      if (!reward || !reward.isActive) throw new LoyaltyError("REWARD_NOT_ACTIVE", 409);
      if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
      const now = new Date();
      if ((reward.availableFrom !== null && reward.availableFrom > now) || (reward.availableUntil !== null && reward.availableUntil <= now)) throw new LoyaltyError("REWARD_NOT_AVAILABLE", 409);
      const schedule = redemptionSchedule(policy, now);
      if (!schedule.configured) throw new LoyaltyError("stopped" in schedule && schedule.stopped ? "RECEIPT_SCHEDULE_STOPPED" : "REDEMPTION_POLICY_NOT_CONFIGURED", 409);
      if (!schedule.started) throw new LoyaltyError("exhausted" in schedule && schedule.exhausted ? "RECEIPT_SCHEDULE_FINISHED" : "REDEMPTION_CYCLE_NOT_STARTED", 409);
      const commonPrice = reward.creditPrice ?? (new Set(reward.pointPrices.map((price) => price.amount)).size === 1 ? reward.pointPrices[0]?.amount : undefined);
      const price = commonPrice;
      if (!price) throw new LoyaltyError("REWARD_UNIFIED_PRICE_REQUIRED", 422);
      const payments = typeof requested === "string" ? [{ pointTypeId: requested, amount: price }] : requested;
      if (payments.reduce((sum, item) => sum + item.amount, 0) !== price) throw new LoyaltyError("REWARD_PAYMENT_TOTAL_MISMATCH", 422);
      const cash = reward.rewardType === "CASH";
      if (cash && !value) throw new LoyaltyError("CREDIT_VALUE_NOT_CONFIGURED", 409);
      if (cash && value?.id !== expectedCreditValueVersionId) throw new LoyaltyError("CASH_REDEMPTION_QUOTE_CHANGED", 409);
      if (cash && policy.maximumCashCredits != null && price > policy.maximumCashCredits) throw new LoyaltyError("CASH_REDEMPTION_MAXIMUM_EXCEEDED", 422);
      if (cash && reward.currency && value && reward.currency !== value.currency) throw new LoyaltyError("CASH_REDEMPTION_CURRENCY_MISMATCH", 422);
      const cashValueMinor = cash && value ? price * value.valueMinor : null;
      if (cashValueMinor != null && !Number.isSafeInteger(cashValueMinor)) throw new LoyaltyError("CASH_REDEMPTION_VALUE_TOO_LARGE", 422);
      if (reward.tierRequired) {
        const [memberTier, requiredTier] = await Promise.all([
          tx.memberTier.findFirst({ where: { memberId, downgradedAt: null }, include: { tier: true } }),
          tx.tier.findFirst({ where: { programId, name: reward.tierRequired } }),
        ]);
        if (!requiredTier || !memberTier || memberTier.tier.rank < requiredTier.rank) throw new LoyaltyError("REWARD_TIER_INSUFFICIENT", 422);
      }
      if (reward.stock != null) {
        const stock = await tx.reward.updateMany({ where: { id: reward.id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
        if (stock.count !== 1) throw new LoyaltyError("REWARD_OUT_OF_STOCK", 409);
      }
      const usableAt = schedule.receiptAt && schedule.receiptAt > now ? schedule.receiptAt : now;
      const availableCouponWhere: Prisma.CouponWhereInput = {
        programId, rewardId: reward.id, assignedRedemptionId: null, usedCount: 0, isActive: true, deletedAt: null,
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: usableAt } }] }, { OR: [{ expiresAt: null }, { expiresAt: { gt: usableAt } }] }],
      };
      const voucherCoupon = reward.rewardType === "VOUCHER" && reward.voucherCodesEnabled
        ? await tx.coupon.findFirst({ where: availableCouponWhere, orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }, { id: "asc" }] }) : null;
      if (reward.rewardType === "VOUCHER" && reward.voucherCodesEnabled && !voucherCoupon) throw new LoyaltyError("VOUCHER_CODES_EXHAUSTED", 409);
      const transactions: CustomPointTransaction[] = [];
      for (const [index, item] of payments.entries()) {
        const pointType = await resolvePointType(tx, programId, { pointTypeId: item.pointTypeId });
        if (!pointType.redeemable) throw new LoyaltyError("POINT_REDEEM_DISABLED", 409);
        if (!reward.pointPrices.some((accepted) => accepted.pointTypeId === pointType.id)) throw new LoyaltyError("REWARD_POINT_TYPE_NOT_ACCEPTED", 422);
        if (!["P", "R"].includes(pointType.code) || (cash && pointType.code !== "P")) throw new LoyaltyError("CASH_REDEMPTION_P_CREDIT_ONLY", 422);
        const debit = await debitWallet(tx, { memberId, programId, pointType, amount: item.amount, action: "REDEEM", source: `reward:${reward.id}`, reason: `Redeem: ${reward.name}`, idempotencyKey: index === 0 ? idempotencyKey : `${idempotencyKey}:wallet:${pointType.id}`, actor: { type: "MEMBER", id: memberId }, metadata: { rewardId: reward.id, payments, creditValueVersionId: value?.id ?? null, cashValueMinor, receiptDate: schedule.receiptDate } });
        transactions.push(debit.transaction);
      }
      const redemption = await tx.rewardRedemption.create({ data: {
        rewardId: reward.id, memberId, pointTypeId: payments.length === 1 ? payments[0]!.pointTypeId : null,
        pointTransactionId: transactions[0]!.id, pointsSpent: price,
        documentNumber: exchangeDocumentNumber().replace(/^EXC/, "RDM"),
        creditValueVersionId: value?.id ?? null, cashValueMinor,
        currency: cash ? value!.currency : reward.currency, receiptAt: schedule.receiptAt,
        receiptScheduleId: "scheduleId" in schedule ? schedule.scheduleId : null,
        metadata: { ...(voucherCoupon ? { voucherCode: voucherCoupon.code } : {}), idempotencyKey, requestedPayment: requested, payments, rewardName: reward.name, rewardType: reward.rewardType, faceValueMinor: reward.faceValueMinor, deliveryInstructions: reward.deliveryInstructions, creditValueMinor: value?.valueMinor ?? null, receiptDate: schedule.receiptDate, timezone: policy.timezone },
        payments: { create: transactions.map((transaction) => ({ pointTypeId: transaction.pointTypeId, transactionId: transaction.id, amount: Math.abs(transaction.amount) })) },
      }, include: { payments: true } });
      if (voucherCoupon) {
        const claimed = await tx.coupon.updateMany({ where: { ...availableCouponWhere, id: voucherCoupon.id }, data: { assignedRedemptionId: redemption.id } });
        if (claimed.count !== 1) throw new LoyaltyError("VOUCHER_CODES_EXHAUSTED", 409);
      }
      await audit(programId, { type: "MEMBER", id: memberId }, "CREDIT_REDEEM", "reward_redemption", redemption.id, {
        rewardId: reward.id, memberId, pointTypeId: redemption.pointTypeId, couponId: voucherCoupon?.id ?? null,
        payments, amount: price, transactionIds: transactions.map((entry) => entry.id),
        transactionId: transactions[0]!.id,
        beforeBalance: transactions[0]!.balanceAfter - transactions[0]!.amount,
        afterBalance: transactions[0]!.balanceAfter,
        balances: auditedWalletBalances(transactions),
      }, `Redeem reward ${reward.name}`, tx);
      return { transaction: transactions[0]!, transactions, redemption: { ...redemption, cashValueMinor: redemption.cashValueMinor == null ? null : Number(redemption.cashValueMinor) }, approvalRequest: null, idempotent: false };
    }, { timeout: 15000 });
  }

  async cancelRewardRedemption(
    programId: string,
    redemptionId: string,
    actor: LedgerActor,
    reason: string,
    expiryOverrides: { key: string; expiresOn: string }[] = [],
  ) {
    if (!reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    return this.db.$transaction((tx) =>
      this.cancelRewardRedemptionWithTransaction(tx, programId, redemptionId, actor, reason, true, expiryOverrides),
    );
  }

  async cancelRewardRedemptionWithTransaction(
    tx: Tx,
    programId: string,
    redemptionId: string,
    actor: LedgerActor,
    reason: string,
    cancelApprovalRequest: boolean,
    expiryOverrides: { key: string; expiresOn: string }[] = [],
  ) {
    await lockLedger(tx, programId);
    const redemption = await tx.rewardRedemption.findFirst({
      where: { id: redemptionId, reward: { programId } },
      include: { reward: true, pointType: true, payments: { include: { pointType: true, transaction: true } } },
    });
    if (!redemption) throw new LoyaltyError("REWARD_REDEMPTION_NOT_FOUND", 404);
    if (redemption.fulfillmentStatus === "CANCELLED") return redemption;
    if (redemption.fulfillmentStatus === "FULFILLED")
      throw new LoyaltyError("REWARD_REDEMPTION_ALREADY_FULFILLED", 409);
    let payments = redemption.payments;
    if (!payments.length && redemption.pointType && redemption.pointTransactionId) {
      const original = await tx.customPointTransaction.findUnique({ where: { id: redemption.pointTransactionId } });
      if (!original) throw new LoyaltyError("POINT_TRANSACTION_NOT_FOUND", 404);
      payments = [{ id: "legacy", redemptionId, pointTypeId: redemption.pointType.id, transactionId: original.id, amount: redemption.pointsSpent, pointType: redemption.pointType, transaction: original }];
    }
    if (!payments.length) throw new LoyaltyError("REWARD_REDEMPTION_LEGACY_REFUND_REQUIRED", 409);
    if (payments.reduce((sum,payment)=>sum+payment.amount,0)!==redemption.pointsSpent) throw new LoyaltyError("REWARD_REFUND_LOTS_INVALID",409);
    const now = new Date(), plan = rewardRefundPlan(payments, now);
    if (new Set(expiryOverrides.map(item=>item.key)).size !== expiryOverrides.length || expiryOverrides.some(item=>!plan.some(lot=>lot.key===item.key && lot.needsNewExpiry))) throw new LoyaltyError("REWARD_REFUND_EXPIRY_INVALID",400);
    const restored = plan.map(lot => {
      const override = expiryOverrides.find(item=>item.key===lot.key);
      if (lot.needsNewExpiry && !override) throw new LoyaltyError("REWARD_REFUND_NEW_EXPIRY_REQUIRED",400);
      let expiresAt = lot.originalExpiresAt ? new Date(lot.originalExpiresAt) : null;
      if (override) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(override.expiresOn)) throw new LoyaltyError("REWARD_REFUND_EXPIRY_INVALID",400);
        const day = new Date(`${override.expiresOn}T00:00:00Z`);
        if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10)!==override.expiresOn) throw new LoyaltyError("REWARD_REFUND_EXPIRY_INVALID",400);
        day.setUTCDate(day.getUTCDate()+1);
        expiresAt = new Date(businessDayStart(day.toISOString().slice(0,10),"Asia/Ho_Chi_Minh").getTime()-1);
        if (expiresAt <= now) throw new LoyaltyError("REWARD_REFUND_EXPIRY_INVALID",400);
      }
      return {...lot,expiresAt};
    });
    const refunds = [];
    for (const payment of payments) {
      refunds.push(await creditWallet(tx, {
        memberId: redemption.memberId, programId, pointType: payment.pointType, amount: payment.amount,
        action: "REVERSAL", source: "admin:reward-cancel", idempotencyKey: `reward-refund:${redemption.id}:${payment.pointTypeId}`,
        reason: reason.trim(), actor, reversedFromId: payment.transactionId,
        restoredLots: restored.filter(lot=>lot.pointTypeId===payment.pointTypeId).map(lot=>({amount:lot.amount,expiresAt:lot.expiresAt})),
        metadata: { rewardId: redemption.rewardId, redemptionId: redemption.id, reversedTransactionId: payment.transactionId, refundLots: restored.filter(lot=>lot.pointTypeId===payment.pointTypeId).map(lot=>({...lot,expiresAt:lot.expiresAt?.toISOString()??null})) },
      }));
    }
    if (redemption.reward.stock != null) {
      await tx.reward.update({
        where: { id: redemption.rewardId },
        data: { stock: { increment: 1 } },
      });
    }
    // An issued code stays attached to its historical owner and is never reissued.
    await tx.coupon.updateMany({ where: { programId, assignedRedemptionId: redemption.id }, data: { isActive: false } });
    const updated = await tx.rewardRedemption.update({
      where: { id: redemption.id },
      data: { fulfillmentStatus: "CANCELLED", cancelledAt: new Date(), receiptDecision: "CANCELLED", receiptDecidedAt: new Date(), receiptDecidedBy: actor.id, metadata: json({ ...(redemption.metadata as Record<string,unknown>??{}), cancellationReason: reason.trim(), refundLots: restored.map(lot=>({...lot,expiresAt:lot.expiresAt?.toISOString()??null})) }) },
    });
    await audit(programId, actor as Parameters<typeof audit>[1], "CREDIT_ADJUSTMENT", "reward_redemption", redemption.id, { operation:"CANCEL_AND_REFUND", memberId:redemption.memberId, refundTransactions:refunds.map(refund=>({id:refund.id,amount:refund.amount,balanceBefore:refund.balanceBefore,balanceAfter:refund.balanceAfter})), refundLots:restored.map(lot=>({...lot,expiresAt:lot.expiresAt?.toISOString()??null})) }, reason.trim(), tx);
    if (cancelApprovalRequest && redemption.approvalRequestId) {
      await tx.approvalRequest.updateMany({
        where: { id: redemption.approvalRequestId, status: "PENDING" },
        data: {
          status: "CANCELLED",
          currentStepOrder: null,
          resolvedAt: new Date(),
          resolvedBy: actor.id,
          resolutionComment: reason.trim(),
        },
      });
    }
    return updated;
  }

  async expire(
    programId: string,
    actor?: LedgerActor,
    pointTypeId?: string,
    force = false,
    memberId?: string,
    pageOptions?: { runId?: string; requestKey?: string; limit: number },
  ): Promise<{ expired: number; expiredPoints: number; runId: string | null; hasMore: boolean }> {
    if (force && (!actor || !pointTypeId)) {
      throw new LoyaltyError("FORCE_EXPIRY_POINT_TYPE_REQUIRED", 400);
    }
    if (force && pointTypeId) {
      const pointType = await resolvePointType(this.db, programId, { pointTypeId }, false);
      if (pointType.code === "R" || pointType.expiryMode === "NEVER") throw new LoyaltyError("POINT_EXPIRY_NOT_CONFIGURED", 409);
    }
    const durableRun = pageOptions && actor ? await this.db.$transaction(async (tx) => {
      await lockLedger(tx, `expiry-run:${programId}:${pageOptions.requestKey ?? pageOptions.runId ?? randomUUID()}`);
      const existing = pageOptions.runId
        ? await tx.pointExpiryRun.findFirst({ where: { id: pageOptions.runId, programId } })
        : pageOptions.requestKey ? await tx.pointExpiryRun.findUnique({ where: { programId_requestKey: { programId, requestKey: pageOptions.requestKey } } }) : null;
      if (existing) {
        if (existing.pointTypeId !== (pointTypeId ?? null) || existing.force !== force) throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
        return existing;
      }
      if (pageOptions.runId) return null;
      if (pointTypeId) await resolvePointType(tx, programId, { pointTypeId }, false);
      await lockLedger(tx, programId);
      const head = await latestLedgerHead(tx, programId);
      return tx.pointExpiryRun.create({ data: { programId, pointTypeId, force, requestKey: pageOptions.requestKey, createdById: actor.id, createdAt: new Date(), cutoffAt: head?.createdAt ?? new Date(0) } });
    }) : null;
    if (pageOptions?.runId && !durableRun && !await this.db.customPointTransaction.findFirst({
      where: { programId, pointTypeId, action: "EXPIRATION", metadata: { path: ["expirationRunId"], equals: pageOptions.runId }, AND: [{ metadata: { path: ["manual"], equals: true } }, { metadata: { path: ["force"], equals: force } }] }, select: { id: true },
    })) throw new LoyaltyError("EXPIRATION_RUN_NOT_FOUND", 404);
    const runId = durableRun?.id ?? pageOptions?.runId ?? randomUUID();
    let expired = 0;
    let expiredPoints = 0;
    const where = {
      programId,
      pointType: { code: { not: "R" }, expiryMode: { not: "NEVER" } },
      ...(memberId ? { memberId } : {}),
      ...(pointTypeId ? { pointTypeId } : {}),
      remainingAmount: { gt: 0 },
      ...(durableRun ? { grantTransaction: { createdAt: { lte: durableRun.cutoffAt } } } : {}),
      ...(!force ? { expiresAt: { lte: durableRun?.createdAt ?? new Date() } } : {}),
    };
    let candidates = await this.db.customPointLot.findMany({
      where,
      include: { pointType: true },
      orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      take: pageOptions?.limit ?? 500,
    });
    while (candidates.length > 0) {
      for (const candidate of candidates) {
        const amount = await this.db.$transaction(async (tx) => {
          await lockLedger(tx, programId);
          const lot = await tx.customPointLot.findUnique({ where: { id: candidate.id } });
          if (!lot || lot.remainingAmount <= 0) return 0;
          const wallet = await tx.customPointWallet.findUniqueOrThrow({
            where: { id: lot.walletId },
          });
          const amount = Math.min(lot.remainingAmount, Math.max(wallet.balance, 0));
          if (amount <= 0) {
            await tx.customPointLot.update({
              where: { id: lot.id },
              data: { remainingAmount: 0 },
            });
            return 0;
          }
          await debitWallet(tx, {
            memberId: lot.memberId,
            programId,
            pointType: candidate.pointType,
            amount,
            lotId: lot.id,
            action: "EXPIRATION",
            source: "system:expiration",
            reason: `${force ? "Force-expired" : "Expired"} lot ${lot.id}`,
            idempotencyKey: `point-expire:${lot.id}`,
            actor: actor ?? { type: "SYSTEM", id: "point-expiration" },
            metadata: {
              lotId: lot.id,
              grantTransactionId: lot.grantTransactionId,
              expirationRunId: runId,
              manual: Boolean(actor),
              force,
            },
          });
          return amount;
        });
        if (amount > 0) {
          expired += 1;
          expiredPoints += amount;
        }
      }
      if (pageOptions) break;
      if (candidates.length < 500) break;
      candidates = await this.db.customPointLot.findMany({
        where,
        include: { pointType: true },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
        take: 500,
      });
    }
    const hasMore = Boolean(pageOptions && await this.db.customPointLot.findFirst({ where, select: { id: true } }));
    if (durableRun && !hasMore) await this.db.pointExpiryRun.updateMany({ where: { id: durableRun.id, programId, completedAt: null }, data: { completedAt: new Date() } });
    return { expired, expiredPoints, runId: expired > 0 || pageOptions ? runId : null, hasMore };
  }

  /** Settle natural expiry before a target-balance snapshot, under its lock.
   * One ledger row per wallet retains each consumed batch in metadata. */
  async settleMemberExpiryWithTransaction(tx: Tx, programId: string, memberId: string, pointTypeIds: string[]) {
    await lockLedger(tx, programId);
    const lots = await tx.customPointLot.findMany({
      where: { programId, memberId, pointTypeId: { in: pointTypeIds }, remainingAmount: { gt: 0 }, expiresAt: { lte: new Date() }, pointType: { code: { not: "R" }, expiryMode: { not: "NEVER" } } },
      orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
    });
    const byWallet = new Map<string, typeof lots>();
    for (const lot of lots) {
      const group = byWallet.get(lot.walletId) ?? []; group.push(lot); byWallet.set(lot.walletId, group);
    }
    const runId = randomUUID();
    for (const [walletId, expiredLots] of byWallet) {
      const wallet = await tx.customPointWallet.findUniqueOrThrow({ where: { id: walletId } });
      const amount = Math.min(Math.max(0, wallet.balance), expiredLots.reduce((sum, lot) => sum + lot.remainingAmount, 0));
      let remaining = amount;
      const consumedLots = expiredLots.flatMap((lot) => {
        const consumed = Math.min(remaining, lot.remainingAmount); remaining -= consumed;
        return consumed ? [{ lotId: lot.id, grantTransactionId: lot.grantTransactionId, amount: consumed, expiresAt: lot.expiresAt!.toISOString() }] : [];
      });
      // No per-lot transactions/queries: even a large backlog settles atomically
      // with the imported target. These are natural expirations, not resettable runs.
      for (let offset = 0; offset < expiredLots.length; offset += 1000) {
        await tx.customPointLot.updateMany({ where: { id: { in: expiredLots.slice(offset, offset + 1000).map((lot) => lot.id) } }, data: { remainingAmount: 0 } });
      }
      if (!amount) continue;
      const updated = await tx.customPointWallet.update({ where: { id: walletId }, data: { balance: { decrement: amount }, totalSpent: { increment: amount } } });
      await appendLedgerTransaction(tx, {
        walletId, memberId, programId, pointTypeId: wallet.pointTypeId, action: "EXPIRATION", amount: -amount,
        balanceBefore: wallet.balance, balanceAfter: updated.balance, source: "system:expiration", reason: "Expired batches before target balance import",
        idempotencyKey: `point-expire-import:${runId}:${walletId}`, actorType: "SYSTEM", actorId: "point-expiration",
        metadata: { expirationRunId: runId, manual: false, force: false, consumedLots },
      });
    }
  }

  async resetExpiry(
    programId: string,
    actor: LedgerActor,
    pointTypeId?: string,
    requestedRunId?: string,
    pageOptions?: { afterId?: string; limit: number },
  ): Promise<{ restored: number; runId: string; nextCursor: string | null }> {
    if (pointTypeId) {
      const pointType = await resolvePointType(this.db, programId, { pointTypeId }, false);
      if (pointType.code === "R" || pointType.expiryMode === "NEVER") throw new LoyaltyError("POINT_EXPIRY_NOT_CONFIGURED", 409);
    }
    const metadataOf = (value: unknown): Record<string, unknown> | null =>
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    const runWhere = {
      programId,
      pointType: { code: { not: "R" }, expiryMode: { not: "NEVER" } },
      ...(pointTypeId ? { pointTypeId } : {}),
      action: "EXPIRATION" as const,
      source: "system:expiration",
      metadata: { path: ["manual"], equals: true },
    };
    const latestManualRun = requestedRunId
      ? null
      : await this.db.customPointTransaction.findFirst({
          where: runWhere,
          select: { metadata: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });
    const discoveredRun = metadataOf(latestManualRun?.metadata);
    const runId =
      requestedRunId ??
      (typeof discoveredRun?.expirationRunId === "string" ? discoveredRun.expirationRunId : null);
    if (!runId) throw new LoyaltyError("EXPIRATION_RUN_NOT_FOUND", 404);

    const where: Prisma.CustomPointTransactionWhereInput = {
      ...runWhere,
      AND: [
        { metadata: { path: ["manual"], equals: true } },
        { metadata: { path: ["expirationRunId"], equals: runId } },
      ],
    };
    if (pageOptions?.afterId && !await this.db.customPointTransaction.findFirst({ where: { ...where, id: pageOptions.afterId }, select: { id: true } })) {
      throw new LoyaltyError("EXPIRATION_RUN_NOT_FOUND", 404);
    }
    let restored = 0, found = false, processed = 0;
    let cursor = pageOptions?.afterId;
    while (true) {
      const page = await this.db.customPointTransaction.findMany({
        where, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 25, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!page.length) break;
      found = true;
      try {
        restored += await this.db.$transaction(async (tx) => {
          await lockLedger(tx, programId);
          let batchRestored = 0;
          const sourceExpirationIds: string[] = [];
          for (const candidate of page) {
            const original = await tx.customPointTransaction.findUnique({ where: { id: candidate.id }, include: { pointType: true } });
            if (!original || original.pointType.code === "R" || original.pointType.expiryMode === "NEVER") continue;
            const member = await tx.member.findFirst({ where: { id: original.memberId, programId, status: "ACTIVE", deletedAt: null }, select: { id: true } });
            if (!member) continue;
            const existing = await tx.customPointTransaction.findFirst({ where: { programId, action: "EXPIRATION_RESET", reversedFromId: original.id }, select: { id: true } });
            if (existing) continue;
            const metadata = metadataOf(original.metadata);
            const rawLots = Array.isArray(metadata?.consumedLots) ? metadata.consumedLots : [];
            const restoredLots = rawLots.filter((lot): lot is { amount: number; expiresAt: string | null } => Boolean(lot) && typeof lot === "object" && typeof (lot as { amount?: unknown }).amount === "number")
              .map((lot) => ({ amount: lot.amount, expiresAt: lot.expiresAt ? new Date(lot.expiresAt) : null }));
            const amount = Math.abs(original.amount);
            await creditWallet(tx, {
              memberId: original.memberId, programId, pointType: original.pointType, amount, action: "EXPIRATION_RESET",
              source: "admin:expiration-reset", reason: `Reset expiration run ${runId}`, idempotencyKey: `point-expiration-reset:${original.id}`,
              actor, reversedFromId: original.id,
              restoredLots: restoredLots.length ? restoredLots : [{ amount, expiresAt: original.expiresAt }],
              metadata: { expirationRunId: runId, reversedExpirationId: original.id },
            });
            batchRestored += amount; sourceExpirationIds.push(original.id);
          }
          if (batchRestored) await audit(programId, actor as Parameters<typeof audit>[1], "CREDIT_ADJUSTMENT", "point_expiration_run", runId,
            { operation: "RESET_EXPIRY_BATCH", restored: batchRestored, sourceExpirationIds }, `Reset expiration run ${runId}`, tx);
          return batchRestored;
        }, { timeout: 15000, maxWait: 15000 });
      } catch (cause) {
        throw Object.assign(new LoyaltyError("EXPIRATION_RESET_INTERRUPTED", 503), { cause });
      }
      cursor = page[page.length - 1]!.id;
      processed += page.length;
      if (pageOptions && processed >= pageOptions.limit) return { restored, runId, nextCursor: cursor };
      if (page.length < 25) break;
    }
    if (!found && !pageOptions?.afterId) throw new LoyaltyError("EXPIRATION_RUN_NOT_FOUND", 404);
    return { restored, runId, nextCursor: null };
  }

  async expiringNotices(programId: string) {
    const types = await this.db.pointTypeDefinition.findMany({
      where: {
        programId,
        archivedAt: null,
        expiryMode: { not: "NEVER" },
      },
    });
    const warnings = (type: typeof types[number]) => [...new Set([...type.expiryWarningDays, ...(type.code === "P" ? [15] : [])])].sort((a,b) => a-b);
    const warningByType = new Map(types.map((type) => [type.id, warnings(type)]));
    const maxDays = Math.max(0, ...types.flatMap(warnings));
    const now = new Date();
    const lots = await this.db.customPointLot.findMany({
      where: {
        programId,
        remainingAmount: { gt: 0 },
        expiresAt: { gt: now, lte: new Date(now.getTime() + maxDays * DAY_MS) },
        member: { status: "ACTIVE", deletedAt: null },
      },
      include: {
        pointType: { select: { code: true, name: true, unitLabel: true } },
        member: {
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            locale: true,
          },
        },
      },
    });
    const notices = [];
    for (const lot of lots) {
      if (!lot.expiresAt) continue;
      const days = Math.ceil((lot.expiresAt.getTime() - now.getTime()) / DAY_MS);
      const warning = warningByType
        .get(lot.pointTypeId)
        ?.find((candidate) => candidate >= days && !lot.warningDaysSent.includes(candidate) &&
          // A delayed job can cross several thresholds. Send only the closest
          // useful reminder; never send an older, wider threshold afterwards.
          !lot.warningDaysSent.some((sent) => sent < candidate));
      if (warning == null) continue;
      notices.push({
        lotId: lot.id,
        memberId: lot.memberId,
        pointType: lot.pointType,
        amount: lot.remainingAmount,
        expiresAt: lot.expiresAt,
        days,
        warningDays: warning,
        member: lot.member,
      });
    }
    return notices;
  }

  async markExpiryNoticeSent(lotId: string, warningDays: number): Promise<void> {
    await this.db.customPointLot.updateMany({
      where: { id: lotId, NOT: { warningDaysSent: { has: warningDays } } },
      data: { warningDaysSent: { push: warningDays } },
    });
  }

  async clearMember(
    programId: string,
    memberId: string,
    actor: LedgerActor,
    reason: string,
    idempotencyKey: string,
  ) {
    return this.db.$transaction((tx) =>
      this.clearMemberWithTransaction(tx, programId, memberId, actor, reason, idempotencyKey),
    );
  }

  async clearMemberWithTransaction(
    tx: Prisma.TransactionClient,
    programId: string,
    memberId: string,
    actor: LedgerActor,
    reason: string,
    idempotencyKey: string,
  ) {
    await lockLedger(tx, programId);
    if (!reason.trim()) throw new LoyaltyError("POINT_REASON_REQUIRED", 400);
    const member = await tx.member.findFirst({ where: { id: memberId, programId } });
    if (!member) throw new LoyaltyError("MEMBER_NOT_FOUND", 404);
    const wallets = await tx.customPointWallet.findMany({
      where: { memberId, programId, balance: { gt: 0 } },
      include: { pointType: true },
    });
    const transactions = [];
    for (const wallet of wallets) {
      const result = await debitWallet(tx, {
        memberId,
        programId,
        pointType: wallet.pointType,
        amount: wallet.balance,
        action: "CLEARANCE",
        source: "system:offboarding",
        reason: reason.trim(),
        idempotencyKey: `${idempotencyKey}:${wallet.pointTypeId}`,
        actor,
      });
      transactions.push(result.transaction);
    }
    await tx.pointAllowance.updateMany({
      where: { memberId, programId, cycleEnd: { gt: new Date() } },
      data: { remaining: 0 },
    });
    await tx.member.update({
      where: { id: memberId },
      data: {
        status: "INACTIVE",
        deactivatedAt: member.deactivatedAt ?? new Date(),
        deletedAt: member.deletedAt ?? new Date(),
        lastWorkingDay: null,
        offboardingReason: null,
      },
    });
    return transactions;
  }
}

export const walletService = new WalletService();
