import { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit, type AuditActor } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { businessDayStart, programBook } from "../../lib/program-book.js";
import { requireCapability } from "../../lib/permissions.js";

const recipientIdsSchema = z
  .array(z.string().min(1))
  .min(1)
  .max(500)
  .transform((ids) => [...new Set(ids)]);
const awardSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    year: z.number().int().min(2000).max(2100),
    metric: z.enum(["GIVEN", "RECEIVED", "BALANCE", "MANUAL"]),
    minimum: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
    recipientScope: z.enum(["ALL", "SELECTED"]).optional(),
    memberIds: recipientIdsSchema.optional(),
  })
  .superRefine((value, context) => {
    if (value.metric !== "MANUAL" && value.minimum === undefined)
      context.addIssue({ code: "custom", path: ["minimum"], message: "Set the award threshold" });
    if (value.recipientScope === "SELECTED" && !value.memberIds?.length)
      context.addIssue({
        code: "custom",
        path: ["memberIds"],
        message: "Select at least one employee",
      });
    if (value.recipientScope !== "SELECTED" && value.memberIds !== undefined)
      context.addIssue({
        code: "custom",
        path: ["memberIds"],
        message: "Employee selection requires SELECTED recipients",
      });
  });
type AwardRule = {
  year: number;
  metric: "GIVEN" | "RECEIVED" | "BALANCE" | "MANUAL";
  minimum?: number | null;
  recipientScope?: "ALL" | "SELECTED";
  memberIds?: string[];
};

async function assignAward(
  tx: Prisma.TransactionClient,
  programId: string,
  actor: AuditActor,
  id: string,
  rule: AwardRule,
  legacyIds?: string[],
) {
  const memberIds = rule.recipientScope === "SELECTED" ? rule.memberIds : legacyIds;
  if (rule.recipientScope === "SELECTED" && !memberIds?.length)
    throw new LoyaltyError("SELECT_AWARD_RECIPIENTS", 400);
  const members = await tx.member.findMany({
    where: {
      programId,
      deletedAt: null,
      status: "ACTIVE",
      ...(memberIds ? { id: { in: memberIds } } : {}),
    },
    select: { id: true },
  });
  if (legacyIds && new Set(legacyIds).size !== members.length)
    throw new LoyaltyError("AWARD_RECIPIENT_NOT_FOUND", 400);
  // Saved selections retain former employees for configuration/history; only
  // employees still active when Assign is clicked can receive a new award.
  const policy = await programBook(tx, programId);
  const end = businessDayStart(`${rule.year + 1}-01-01`, policy.timezone),
    start = businessDayStart(`${rule.year}-01-01`, policy.timezone);
  const totals =
    rule.metric === "MANUAL"
      ? []
      : await tx.customPointTransaction.groupBy({
          by: ["memberId"],
          where: {
            programId,
            memberId: { in: members.map((member) => member.id) },
            pointType: { code: { in: ["P", "R"] } },
            createdAt: { lt: end, ...(rule.metric !== "BALANCE" ? { gte: start } : {}) },
            ...(rule.metric === "GIVEN"
              ? { action: "GIVE_OUT" }
              : rule.metric === "RECEIVED"
                ? { action: "GIVE_IN" }
                : {}),
          },
          _sum: { amount: true },
        });
  const amounts = new Map(
    totals.map((row) => [
      row.memberId,
      rule.metric === "GIVEN" ? Math.abs(row._sum.amount ?? 0) : (row._sum.amount ?? 0),
    ]),
  );
  if (rule.metric === "GIVEN") {
    const legacy = await tx.customPointTransaction.findMany({
      where: {
        programId,
        memberId: { in: members.map((member) => member.id) },
        action: "GIVE_ALLOWANCE_OUT",
        createdAt: { gte: start, lt: end },
      },
      select: { memberId: true, metadata: true },
    });
    for (const entry of legacy)
      amounts.set(
        entry.memberId,
        (amounts.get(entry.memberId) ?? 0) +
          Number((entry.metadata as Record<string, unknown> | null)?.allowanceSpent ?? 0),
      );
  }
  const qualified = members
    .filter(
      (member) => rule.metric === "MANUAL" || (amounts.get(member.id) ?? 0) >= (rule.minimum ?? 0),
    )
    .map((member) => member.id);
  const unlockedAt = new Date();
  const updated = await tx.memberBadge.updateMany({
    where: { badgeId: id, memberId: { in: qualified }, unlockedAt: null },
    data: { progress: 100, unlockedAt },
  });
  const created = await tx.memberBadge.createMany({
    data: qualified.map((memberId) => ({ memberId, badgeId: id, progress: 100, unlockedAt })),
    skipDuplicates: true,
  });
  const assigned = updated.count + created.count;
  await audit(
    programId,
    actor,
    "CONFIG_CHANGE",
    "year_end_award",
    id,
    {
      year: rule.year,
      metric: rule.metric,
      recipientScope: rule.recipientScope ?? (legacyIds ? "SELECTED" : "ALL"),
      qualified: qualified.length,
      newlyAssigned: assigned,
    },
    undefined,
    tx,
  );
  return { qualified: qualified.length, newlyAssigned: assigned };
}

export function yearEndAwardsRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get(
    "/admin/year-end-awards",
    { preHandler: [requireCapability("badge.view")] },
    async (request, reply) => {
      const awards = await prisma.badge.findMany({
        where: {
          programId: request.programId,
          isActive: true,
          conditions: { path: ["yearEndAward"], not: Prisma.AnyNull },
        },
        include: { _count: { select: { memberBadges: { where: { unlockedAt: { not: null } } } } } },
        orderBy: { createdAt: "desc" },
      });
      const ids = [
        ...new Set(
          awards.flatMap(
            (award) =>
              (award.conditions as { yearEndAward: AwardRule }).yearEndAward.memberIds ?? [],
          ),
        ),
      ];
      const members = ids.length
        ? await prisma.member.findMany({
            where: { programId: request.programId, id: { in: ids } },
            select: { id: true, firstName: true, lastName: true, email: true, status: true },
          })
        : [];
      const byId = new Map(members.map((member) => [member.id, member]));
      return reply.send({
        data: awards.map((award) => ({
          ...award,
          selectedMembers: (
            (award.conditions as { yearEndAward: AwardRule }).yearEndAward.memberIds ?? []
          ).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])),
        })),
      });
    },
  );
  app.get(
    "/admin/year-end-awards/member-search",
    { preHandler: [requireCapability("badge.manage")] },
    async (request, reply) => {
      const query = z.object({ search: z.string().trim().min(2).max(120) }).parse(request.query);
      const items = await prisma.member.findMany({
        where: {
          programId: request.programId,
          status: "ACTIVE",
          deletedAt: null,
          OR: [
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
            { email: { contains: query.search, mode: "insensitive" } },
          ],
        },
        select: { id: true, firstName: true, lastName: true, email: true },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
        take: 30,
      });
      return reply.send({ data: { items } });
    },
  );
  app.post(
    "/admin/year-end-awards",
    { preHandler: [requireCapability("badge.manage")] },
    async (request, reply) => {
      const body = awardSchema.parse(request.body);
      const badge = await prisma.$transaction(async (tx) => {
        if (body.recipientScope === "SELECTED") {
          const count = await tx.member.count({
            where: {
              programId: request.programId,
              deletedAt: null,
              status: "ACTIVE",
              id: { in: body.memberIds! },
            },
          });
          if (count !== body.memberIds!.length)
            throw new LoyaltyError("AWARD_RECIPIENT_NOT_FOUND", 400);
        }
        const rule: AwardRule = {
          year: body.year,
          metric: body.metric,
          minimum: body.minimum ?? null,
          ...(body.recipientScope ? { recipientScope: body.recipientScope } : {}),
          ...(body.recipientScope === "SELECTED" ? { memberIds: body.memberIds } : {}),
        };
        const created = await tx.badge.create({
          data: {
            programId: request.programId,
            name: `${body.name} · ${body.year}`,
            type: "TEMPORAL",
            description: `Year-end appreciation ${body.year}`,
            conditions: { yearEndAward: rule },
          },
        });
        await audit(
          request.programId,
          request.actor,
          "CONFIG_CHANGE",
          "year_end_award",
          created.id,
          body,
          undefined,
          tx,
        );
        return created;
      });
      return reply.status(201).send({ data: badge });
    },
  );
  app.delete(
    "/admin/year-end-awards/:id",
    { preHandler: [requireCapability("badge.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      await prisma.$transaction(
        async (tx) => {
          // Serialize deletion with Assign so no badge can be granted after removal.
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`award:${id}`}))::text`;
          const award = await tx.badge.findFirst({
            where: {
              id,
              programId: request.programId,
              conditions: { path: ["yearEndAward"], not: Prisma.AnyNull },
            },
          });
          if (!award) throw new LoyaltyError("YEAR_END_AWARD_NOT_FOUND", 404);
          const recipients = await tx.memberBadge.findMany({
            where: { badgeId: id, unlockedAt: { not: null } },
            select: { memberId: true, unlockedAt: true },
            orderBy: { memberId: "asc" },
          });
          if (!award.isActive && recipients.length === 0) return;
          await tx.badge.update({ where: { id }, data: { isActive: false } });
          await tx.memberBadge.updateMany({
            where: { badgeId: id },
            data: { progress: 0, unlockedAt: null, notifiedAt: null },
          });
          await audit(
            request.programId,
            request.actor,
            "CONFIG_CHANGE",
            "year_end_award",
            id,
            {
              deleted: true,
              name: award.name,
              previouslyActive: award.isActive,
              revokedCount: recipients.length,
              revokedRecipients: recipients.map((recipient) => ({
                memberId: recipient.memberId,
                assignedAt: recipient.unlockedAt!.toISOString(),
              })),
            },
            undefined,
            tx,
          );
        },
        { timeout: 30000 },
      );
      return reply.status(204).send();
    },
  );
  app.get(
    "/admin/year-end-awards/:id/recipients",
    { preHandler: [requireCapability("badge.view")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const query = z
        .object({
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(10),
          search: z.string().trim().max(120).optional(),
        })
        .parse(request.query);
      const award = await prisma.badge.findFirst({
        where: {
          id,
          programId: request.programId,
          conditions: { path: ["yearEndAward"], not: Prisma.AnyNull },
        },
        select: { id: true },
      });
      if (!award) throw new LoyaltyError("YEAR_END_AWARD_NOT_FOUND", 404);
      const where: Prisma.MemberBadgeWhereInput = {
        badgeId: id,
        unlockedAt: { not: null },
        member: {
          programId: request.programId,
          ...(query.search
            ? {
                OR: [
                  { firstName: { contains: query.search, mode: "insensitive" } },
                  { lastName: { contains: query.search, mode: "insensitive" } },
                  { email: { contains: query.search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
      };
      const [items, total] = await Promise.all([
        prisma.memberBadge.findMany({
          where,
          select: {
            id: true,
            unlockedAt: true,
            member: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                department: true,
                status: true,
              },
            },
          },
          orderBy: [{ unlockedAt: "desc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.memberBadge.count({ where }),
      ]);
      return reply.send({
        data: {
          items,
          total,
          page: query.page,
          pageSize: query.pageSize,
          totalPages: Math.ceil(total / query.pageSize),
        },
      });
    },
  );
  app.post(
    "/admin/year-end-awards/:id/assign",
    { preHandler: [requireCapability("badge.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const body = z
        .object({
          memberIds: recipientIdsSchema.optional(),
          recipientScope: z.enum(["ALL", "SELECTED"]).optional(),
        })
        .strict()
        .parse(request.body ?? {});
      const result = await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`award:${id}`}))::text`;
          const award = await tx.badge.findFirst({
            where: { id, programId: request.programId, isActive: true },
          });
          const rule = (award?.conditions as { yearEndAward?: AwardRule } | null)?.yearEndAward;
          if (!award || !rule) throw new LoyaltyError("YEAR_END_AWARD_NOT_FOUND", 404);
          // Older manual awards did not save recipients. Use a per-award picker
          // for those only; configured awards cannot override the saved audience.
          const legacyManual = rule.metric === "MANUAL" && !rule.recipientScope;
          if (!legacyManual && (body.memberIds !== undefined || body.recipientScope !== undefined))
            throw new LoyaltyError("MANUAL_AWARD_RECIPIENTS_ONLY", 400);
          if (legacyManual && body.recipientScope === "ALL" && body.memberIds !== undefined)
            throw new LoyaltyError("SELECT_AWARD_RECIPIENTS", 400);
          if (legacyManual && body.recipientScope !== "ALL" && !body.memberIds?.length)
            throw new LoyaltyError("SELECT_AWARD_RECIPIENTS", 400);
          return assignAward(
            tx,
            request.programId,
            request.actor,
            id,
            rule,
            legacyManual ? body.memberIds : undefined,
          );
        },
        { timeout: 30000 },
      );
      return reply.send({ data: result });
    },
  );
  done();
}
