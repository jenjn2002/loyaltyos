import { receiptCyclePeriod, upcomingReceiptCycles } from "@loyaltyos/core/receipt-calendar";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { requireCapability } from "../../lib/permissions.js";
import { companyCalendarDate, receiptScheduleDates } from "../../lib/program-book.js";
import { rewardRefundPlan } from "../../lib/reward-refund-plan.js";
import { lockLedger, walletService } from "../../lib/wallets.js";
import { notifyCreditAdjustment } from "../../lib/member-notifications.js";

const calendarDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid date");
const reasonSchema = z
  .string()
  .trim()
  .min(5)
  .max(500)
  .refine((value) => /\p{L}/u.test(value), "Enter a meaningful reason");
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
const repeatSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(3),
  z.literal(6),
  z.literal(12),
]);
const createSchema = z.union([
  z
    .object({
      startsOn: calendarDay,
      endsOn: calendarDay.nullable().optional(),
      repeatIntervalMonths: repeatSchema,
      receiptMonth: z.number().int().min(1).max(12).nullable().optional(),
      receiptDay: z.number().int().min(1).max(31).nullable().optional(),
      requestKey: z.string().min(8).max(100),
    })
    .strict()
    .superRefine((value, ctx) => {
      const invalid =
        value.repeatIntervalMonths === 0
          ? !value.endsOn || value.receiptMonth != null || value.receiptDay != null
          : value.endsOn != null ||
            value.receiptDay == null ||
            (value.repeatIntervalMonths !== 1 && value.receiptMonth == null);
      if (invalid || !receiptCyclePeriod({ ...value, receiptMonth: value.receiptMonth ?? 1 }))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Choose a valid cycle range, month within the cycle and receipt day.",
        });
    }),
  // Existing clients retain their first-date schedule semantics.
  z
    .object({
      firstReceiptDate: calendarDay,
      repeatIntervalMonths: repeatSchema,
      requestKey: z.string().min(8).max(100),
    })
    .strict(),
]);
const includeRedemption = {
  reward: true,
  member: { select: { id: true, firstName: true, lastName: true, email: true } },
  payments: { include: { pointType: true, transaction: true } },
  pointType: true,
  receiptSchedule: true,
} as const;

export function rewardReceiptScheduleRoutes(
  app: FastifyInstance,
  _opts: unknown,
  done: () => void,
): void {
  app.get(
    "/admin/reward-receipt-schedules",
    { preHandler: [requireCapability("point_type.view")] },
    async (request, reply) => {
      const query = pageSchema.parse(request.query),
        where = { programId: request.programId };
      const total = await prisma.rewardReceiptSchedule.count({ where }),
        totalPages = Math.max(1, Math.ceil(total / query.pageSize)),
        page = Math.min(query.page, totalPages);
      const items = await prisma.rewardReceiptSchedule.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          _count: {
            select: {
              redemptions: { where: { fulfillmentStatus: "PENDING", receiptDecision: null } },
            },
          },
        },
      });
      const activeSchedule = await prisma.rewardReceiptSchedule.findFirst({
        where: { programId: request.programId, status: "ACTIVE" },
        select: { id: true },
      });
      return reply.send({
        data: {
          activeScheduleId: activeSchedule?.id ?? null,
          items: items.map((item) => ({
            ...item,
            nextDates: receiptScheduleDates(item),
            firstPeriod: item.startsOn
              ? receiptCyclePeriod({ ...item, startsOn: item.startsOn })
              : null,
            upcomingPeriods:
              item.startsOn && item.status === "ACTIVE"
                ? upcomingReceiptCycles({ ...item, startsOn: item.startsOn }, companyCalendarDate())
                : [],
            pendingDecisions: item._count.redemptions,
          })),
          page,
          pageSize: query.pageSize,
          total,
          totalPages,
        },
      });
    },
  );
  app.post(
    "/admin/reward-receipt-schedules",
    { preHandler: [requireCapability("point_type.manage")] },
    async (request, reply) => {
      const input = createSchema.parse(request.body);
      const body =
        "startsOn" in input
          ? {
              ...input,
              endsOn: input.repeatIntervalMonths ? null : input.endsOn!,
              receiptMonth: input.repeatIntervalMonths ? (input.receiptMonth ?? 1) : null,
              receiptDay: input.repeatIntervalMonths ? input.receiptDay! : null,
              firstReceiptDate: receiptCyclePeriod({
                ...input,
                receiptMonth: input.receiptMonth ?? 1,
              })!.receiptDate,
            }
          : { ...input, startsOn: null, endsOn: null, receiptMonth: null, receiptDay: null };
      const schedule = await prisma.$transaction(async (tx) => {
        await lockLedger(tx, request.programId);
        const replay = await tx.rewardReceiptSchedule.findUnique({
          where: {
            programId_requestKey: { programId: request.programId, requestKey: body.requestKey },
          },
        });
        if (replay) {
          if (
            replay.firstReceiptDate !== body.firstReceiptDate ||
            replay.repeatIntervalMonths !== body.repeatIntervalMonths ||
            replay.startsOn !== body.startsOn ||
            replay.endsOn !== body.endsOn ||
            replay.receiptMonth !== body.receiptMonth ||
            replay.receiptDay !== body.receiptDay
          )
            throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
          return replay;
        }
        if (body.startsOn && !body.repeatIntervalMonths && body.endsOn! < companyCalendarDate())
          throw new LoyaltyError("RECEIPT_PERIOD_ENDED", 400);
        if (!body.startsOn && body.firstReceiptDate < companyCalendarDate())
          throw new LoyaltyError("RECEIPT_DATE_IN_PAST", 400);
        if (
          await tx.rewardReceiptSchedule.findFirst({
            where: { programId: request.programId, status: "ACTIVE" },
          })
        )
          throw new LoyaltyError("RECEIPT_SCHEDULE_ALREADY_ACTIVE", 409);
        const result = await tx.rewardReceiptSchedule.create({
          data: { ...body, programId: request.programId, createdBy: request.actor.id },
        });
        await audit(
          request.programId,
          request.actor,
          "CONFIG_CHANGE",
          "reward_receipt_schedule",
          result.id,
          { created: body },
          undefined,
          tx,
        );
        return result;
      });
      return reply
        .status(201)
        .send({ data: { ...schedule, nextDates: receiptScheduleDates(schedule) } });
    },
  );
  app.post(
    "/admin/reward-receipt-schedules/:id/stop",
    { preHandler: [requireCapability("point_type.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params),
        { reason } = z.object({ reason: reasonSchema }).parse(request.body);
      const stopped = await prisma.$transaction(async (tx) => {
        await lockLedger(tx, request.programId);
        const existing = await tx.rewardReceiptSchedule.findFirst({
          where: { id, programId: request.programId },
        });
        if (!existing) throw new LoyaltyError("RECEIPT_SCHEDULE_NOT_FOUND", 404);
        if (existing.status === "STOPPED") return existing;
        const result = await tx.rewardReceiptSchedule.update({
          where: { id },
          data: {
            status: "STOPPED",
            stoppedAt: new Date(),
            stoppedBy: request.actor.id,
            stopReason: reason,
          },
        });
        await audit(
          request.programId,
          request.actor,
          "CONFIG_CHANGE",
          "reward_receipt_schedule",
          id,
          { status: { before: existing.status, after: "STOPPED" } },
          reason,
          tx,
        );
        return result;
      });
      return reply.send({ data: stopped });
    },
  );
  app.get(
    "/admin/reward-receipt-schedules/:id/redemptions",
    { preHandler: [requireCapability("reward.view")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params),
        query = pageSchema
          .extend({ unresolved: z.enum(["true", "false"]).default("false") })
          .parse(request.query);
      const schedule = await prisma.rewardReceiptSchedule.findFirst({
        where: { id, programId: request.programId },
      });
      if (!schedule) throw new LoyaltyError("RECEIPT_SCHEDULE_NOT_FOUND", 404);
      const where = {
        receiptScheduleId: id,
        reward: { programId: request.programId },
        ...(query.unresolved === "true"
          ? { fulfillmentStatus: "PENDING" as const, receiptDecision: null }
          : {}),
      };
      const total = await prisma.rewardRedemption.count({ where }),
        totalPages = Math.max(1, Math.ceil(total / query.pageSize)),
        page = Math.min(query.page, totalPages);
      const rows = await prisma.rewardRedemption.findMany({
        where,
        include: includeRedemption,
        orderBy: [{ redeemedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const items = [];
      for (const row of rows) {
        let payments = row.payments;
        if (!payments.length && row.pointType && row.pointTransactionId) {
          const original = await prisma.customPointTransaction.findUnique({
            where: { id: row.pointTransactionId },
          });
          if (original)
            payments = [
              {
                id: "legacy",
                redemptionId: row.id,
                pointTypeId: row.pointType.id,
                transactionId: original.id,
                amount: row.pointsSpent,
                pointType: row.pointType,
                transaction: original,
              },
            ];
        }
        items.push({
          id: row.id,
          documentNumber: row.documentNumber,
          rewardName:
            (row.metadata as { rewardName?: string } | null)?.rewardName ?? row.reward.name,
          member: row.member,
          pointsSpent: row.pointsSpent,
          receiptAt: row.receiptAt,
          redeemedAt: row.redeemedAt,
          fulfillmentStatus: row.fulfillmentStatus,
          receiptDecision: row.receiptDecision,
          refundLots: row.fulfillmentStatus === "PENDING" ? rewardRefundPlan(payments) : [],
        });
      }
      return reply.send({
        data: { schedule, items, total, totalPages, page, pageSize: query.pageSize },
      });
    },
  );
  app.post(
    "/admin/reward-receipt-schedules/:id/redemptions/:redemptionId/continue",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id, redemptionId } = z
          .object({ id: z.string().min(1), redemptionId: z.string().min(1) })
          .parse(request.params),
        { reason } = z.object({ reason: reasonSchema }).parse(request.body);
      await prisma.$transaction(async (tx) => {
        await lockLedger(tx, request.programId);
        const row = await tx.rewardRedemption.findFirst({
          where: {
            id: redemptionId,
            receiptScheduleId: id,
            reward: { programId: request.programId },
          },
          include: { receiptSchedule: true },
        });
        if (!row) throw new LoyaltyError("REWARD_REDEMPTION_NOT_FOUND", 404);
        if (row.receiptSchedule?.status !== "STOPPED")
          throw new LoyaltyError("RECEIPT_SCHEDULE_NOT_STOPPED", 409);
        if (row.fulfillmentStatus !== "PENDING")
          throw new LoyaltyError("REWARD_NOT_AVAILABLE_TO_USE", 409);
        if (row.receiptDecision === "CONTINUE") return;
        await tx.rewardRedemption.update({
          where: { id: redemptionId },
          data: {
            receiptDecision: "CONTINUE",
            receiptDecidedAt: new Date(),
            receiptDecidedBy: request.actor.id,
          },
        });
        await audit(
          request.programId,
          request.actor,
          "OTHER",
          "reward_redemption",
          redemptionId,
          {
            operation: "CONTINUE_RECEIPT",
            receiptScheduleId: id,
            receiptAt: row.receiptAt?.toISOString(),
          },
          reason,
          tx,
        );
      });
      return reply.send({ data: { id: redemptionId, receiptDecision: "CONTINUE" } });
    },
  );
  app.post(
    "/admin/reward-receipt-schedules/:id/redemptions/:redemptionId/cancel",
    { preHandler: [requireCapability("reward.manage"), requireCapability("wallet.adjust")] },
    async (request, reply) => {
      const { id, redemptionId } = z
        .object({ id: z.string().min(1), redemptionId: z.string().min(1) })
        .parse(request.params);
      const body = z
        .object({
          reason: reasonSchema,
          expiryOverrides: z
            .array(z.object({ key: z.string().min(1), expiresOn: calendarDay }))
            .max(10000)
            .default([]),
        })
        .parse(request.body);
      const notifications = await prisma.$transaction(
        async (tx) => {
          await lockLedger(tx, request.programId);
          const row = await tx.rewardRedemption.findFirst({
            where: {
              id: redemptionId,
              receiptScheduleId: id,
              reward: { programId: request.programId },
            },
            include: { receiptSchedule: true, payments: true },
          });
          if (!row) throw new LoyaltyError("REWARD_REDEMPTION_NOT_FOUND", 404);
          if (row.receiptSchedule?.status !== "STOPPED")
            throw new LoyaltyError("RECEIPT_SCHEDULE_NOT_STOPPED", 409);
          await walletService.cancelRewardRedemptionWithTransaction(
            tx,
            request.programId,
            redemptionId,
            request.actor,
            body.reason,
            true,
            body.expiryOverrides,
          );
          return row.fulfillmentStatus === "CANCELLED"
            ? []
            : row.payments.map((payment) => ({
                memberId: row.memberId,
                pointTypeId: payment.pointTypeId,
                amount: payment.amount,
              }));
        },
        { timeout: 15000 },
      );
      for (const item of notifications)
        await notifyCreditAdjustment(
          request.programId,
          item.memberId,
          item.pointTypeId,
          item.amount,
          body.reason,
        );
      return reply.send({
        data: { id: redemptionId, fulfillmentStatus: "CANCELLED", refunded: true },
      });
    },
  );
  done();
}
