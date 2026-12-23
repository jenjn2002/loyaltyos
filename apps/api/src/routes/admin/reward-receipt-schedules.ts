import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { requireCapability } from "../../lib/permissions.js";
import { companyCalendarDate, receiptScheduleDates } from "../../lib/program-book.js";
import { lockLedger } from "../../lib/wallets.js";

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
      const body = z
        .object({
          firstReceiptDate: calendarDay,
          repeatIntervalMonths: z.union([
            z.literal(0),
            z.literal(1),
            z.literal(3),
            z.literal(6),
            z.literal(12),
          ]),
          requestKey: z.string().min(8).max(100),
        })
        .parse(request.body);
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
            replay.repeatIntervalMonths !== body.repeatIntervalMonths
          )
            throw new LoyaltyError("POINT_IDEMPOTENCY_CONFLICT", 409);
          return replay;
        }
        if (body.firstReceiptDate < companyCalendarDate())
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
  done();
}
