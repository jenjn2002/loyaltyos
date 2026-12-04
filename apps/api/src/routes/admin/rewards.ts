import type { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../../db.js";
import { redemptionHistory, redemptionHistoryQuery } from "../../lib/redemption-history.js";
import { audit } from "../../lib/audit.js";
import { createdByForEntities } from "../../lib/created-by.js";
import { LoyaltyError } from "../../lib/errors.js";
import { requireCapability } from "../../lib/permissions.js";
import { lockLedger } from "../../lib/wallets.js";

const priceSchema = z.object({
  pointTypeId: z.string().min(1),
  amount: z.number().int().positive(),
});

const rewardInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(5000).nullable().optional(),
  rewardType: z.string().trim().regex(/^[A-Z][A-Z0-9_]*$/).max(40).default("VOUCHER"),
  creditPrice: z.number().int().positive().optional(),
  voucherCodesEnabled: z.boolean().optional(),
  faceValueMinor: z.number().int().positive().nullable().optional(),
  currency: z.string().trim().transform((value) => value.toUpperCase()).pipe(z.string().regex(/^[A-Z]{3}$/)).nullable().optional(),
  deliveryInstructions: z.string().trim().max(2000).nullable().optional(),
  pointPrices: z.array(priceSchema).min(1).max(50),
  stock: z.number().int().min(0).nullable().optional(),
  imageUrl: z.string().url().nullable().optional(),
  category: z.string().trim().min(1).max(80).nullable().optional(),
  tierRequired: z.string().trim().max(120).nullable().optional(),
  availableFrom: z.string().datetime().nullable().optional(),
  availableUntil: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(false),
});

async function validatePrices(
  programId: string,
  prices: z.infer<typeof priceSchema>[],
  rewardType = "VOUCHER",
): Promise<void> {
  if (new Set(prices.map((price) => price.pointTypeId)).size !== prices.length)
    throw new LoyaltyError("REWARD_DUPLICATE_POINT_TYPE", 400);
  const valid = await prisma.pointTypeDefinition.count({
    where: {
      programId,
      id: { in: prices.map((price) => price.pointTypeId) },
      isActive: true,
      archivedAt: null,
      redeemable: true,
      code: rewardType === "CASH" ? "P" : { in: ["P", "R"] },
    },
  });
  if (valid !== prices.length) throw new LoyaltyError("REWARD_POINT_TYPE_NOT_REDEEMABLE", 422);
}

function availabilityDates(input: {
  availableFrom?: string | null;
  availableUntil?: string | null;
}) {
  const availableFrom = input.availableFrom ? new Date(input.availableFrom) : null;
  const availableUntil = input.availableUntil ? new Date(input.availableUntil) : null;
  if (availableFrom && availableUntil && availableUntil <= availableFrom)
    throw new LoyaltyError("REWARD_AVAILABILITY_INVALID", 400);
  return { availableFrom, availableUntil };
}

const rewardInclude = {
  pointPrices: {
    include: {
      pointType: {
        select: { id: true, code: true, name: true, unitLabel: true, color: true },
      },
    },
    orderBy: { pointType: { sortOrder: "asc" as const } },
  },
  redemptions: { select: { id: true, memberId: true } },
} satisfies Prisma.RewardInclude;

export function adminRewardsRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.post(
    "/admin/rewards",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const body = rewardInputSchema.parse(request.body);
      await validatePrices(request.programId, body.pointPrices, body.rewardType);
      const creditPrice = body.creditPrice ?? body.pointPrices[0]!.amount;
      if (body.pointPrices.some((price) => price.amount !== creditPrice)) throw new LoyaltyError("REWARD_UNIFIED_PRICE_REQUIRED", 400);
      const dates = availabilityDates(body);
      const reward = await prisma.reward.create({
        data: {
          programId: request.programId,
          name: body.name,
          description: body.description,
          // Kept as a compatibility projection for older API clients.
          pointsCost: creditPrice, creditPrice, rewardType: body.rewardType, faceValueMinor: body.faceValueMinor, currency: body.currency, deliveryInstructions: body.deliveryInstructions,
          voucherCodesEnabled: body.rewardType === "VOUCHER",
          stock: body.stock,
          imageUrl: body.imageUrl,
          category: body.category,
          tierRequired: body.tierRequired,
          ...dates,
          isActive: body.isActive,
          pointPrices: {
            create: body.pointPrices.map((price) => ({
              programId: request.programId,
              pointTypeId: price.pointTypeId,
              amount: price.amount,
            })),
          },
        },
        include: rewardInclude,
      });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", reward.id, {
        created: true,
        pointPrices: body.pointPrices,
      });
      return reply.status(201).send({ data: reward });
    },
  );

  app.post("/admin/rewards/:id/coupons/attach", { preHandler: [requireCapability("coupon.manage"), requireCapability("reward.manage")] }, async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const { couponIds } = z.object({ couponIds: z.array(z.string().min(1)).min(1).max(500) }).parse(request.body);
    const attached = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${request.programId}))::text`;
      const reward = await tx.reward.findFirst({ where: { id, programId: request.programId, rewardType: "VOUCHER", deletedAt: null } });
      if (!reward) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      const codes = await tx.coupon.findMany({ where: { id: { in: couponIds }, programId: request.programId, rewardId: null, assignedRedemptionId: null, usedCount: 0, deletedAt: null } });
      if (codes.length !== new Set(couponIds).size) throw new LoyaltyError("COUPON_CANNOT_ATTACH", 409);
      const result = await tx.coupon.updateMany({ where: { id: { in: couponIds }, programId: request.programId, rewardId: null, assignedRedemptionId: null, usedCount: 0, deletedAt: null }, data: { rewardId: id, mode: "INDIVIDUAL", maxUses: 1, maxUsesPerMember: 1 } });
      if (result.count !== codes.length) throw new LoyaltyError("COUPON_CANNOT_ATTACH", 409);
      await tx.reward.update({ where: { id }, data: { voucherCodesEnabled: true } });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, { attachedCouponIds: couponIds }, undefined, tx);
      return result.count;
    });
    return reply.send({ data: { attached } });
  });

  app.get(
    "/admin/rewards",
    { preHandler: [requireCapability("reward.view")] },
    async (request, reply) => {
      const query = z
        .object({
          category: z.string().optional(),
          isActive: z.enum(["true", "false"]).optional(),
          pointTypeId: z.string().optional(),
          minPoints: z.coerce.number().int().min(0).optional(),
          maxPoints: z.coerce.number().int().min(0).optional(),
          tierRequired: z.string().optional(),
          search: z.string().trim().max(120).optional(),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .parse(request.query);
      const where: Prisma.RewardWhereInput = {
        programId: request.programId,
        deletedAt: null,
        ...(query.category ? { category: query.category } : {}),
        ...(query.isActive ? { isActive: query.isActive === "true" } : {}),
        ...(query.tierRequired ? { tierRequired: query.tierRequired } : {}),
        ...(query.search ? { name: { contains: query.search, mode: "insensitive" as const } } : {}),
        ...([query.pointTypeId, query.minPoints, query.maxPoints].some((value) => value != null)
          ? {
              pointPrices: {
                some: {
                  ...(query.pointTypeId ? { pointTypeId: query.pointTypeId } : {}),
                  ...(query.minPoints != null || query.maxPoints != null
                    ? {
                        amount: {
                          ...(query.minPoints != null ? { gte: query.minPoints } : {}),
                          ...(query.maxPoints != null ? { lte: query.maxPoints } : {}),
                        },
                      }
                    : {}),
                },
              },
            }
          : {}),
      };
      const [items, total] = await Promise.all([
        prisma.reward.findMany({
          where,
          include: rewardInclude,
          orderBy: { createdAt: "desc" },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.reward.count({ where }),
      ]);
      const rewardIds = items.map((reward) => reward.id);
      const [creators, pendingFulfillmentRows] = await Promise.all([
        createdByForEntities(request.programId, "reward", rewardIds),
        rewardIds.length > 0
          ? prisma.rewardRedemption.groupBy({
              by: ["rewardId"],
              where: { rewardId: { in: rewardIds }, fulfillmentStatus: "PENDING" },
              _count: { _all: true },
            })
          : Promise.resolve([]),
      ]);
      const pendingFulfillmentCounts = new Map(
        pendingFulfillmentRows.map((row) => [row.rewardId, row._count._all]),
      );
      return reply.send({
        data: {
          items: items.map((reward) => ({
            ...reward,
            createdBy: creators.get(reward.id) ?? null,
            pendingFulfillmentCount: pendingFulfillmentCounts.get(reward.id) ?? 0,
          })),
          total,
          page: query.page,
          pageSize: query.pageSize,
          totalPages: Math.ceil(total / query.pageSize),
        },
      });
    },
  );

  app.get(
    "/admin/rewards/redemption-stats",
    { preHandler: [requireCapability("reward.view")] },
    async (request, reply) => {
      const query = z.object({
        rewardId: z.string().min(1).optional(),
        period: z.enum(["7d", "30d", "90d", "365d"]).default("30d"),
      }).parse(request.query);
      const days = Number.parseInt(query.period, 10);
      const since = new Date(Date.now() - days * 86_400_000);
      const where = {
        reward: { programId: request.programId, ...(query.rewardId ? { id: query.rewardId } : {}) },
        redeemedAt: { gte: since },
      };
      if (query.rewardId) {
        const ownedReward = await prisma.reward.findFirst({ where: { id: query.rewardId, programId: request.programId, deletedAt: null }, select: { id: true } });
        if (!ownedReward) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      }
      const [totalRedemptions, pointTotals, uniqueMembers, grouped, pendingFulfillmentCount] = await Promise.all([
        prisma.rewardRedemption.count({ where }),
        prisma.rewardRedemption.aggregate({ where, _sum: { pointsSpent: true } }),
        prisma.rewardRedemption.findMany({ where, distinct: ["memberId"], select: { memberId: true } }),
        prisma.rewardRedemption.groupBy({ by: ["rewardId"], where, _count: { _all: true }, _sum: { pointsSpent: true } }),
        prisma.rewardRedemption.count({
          where: {
            reward: { programId: request.programId, ...(query.rewardId ? { id: query.rewardId } : {}) },
            fulfillmentStatus: "PENDING",
          },
        }),
      ]);
      const rewardIds = grouped.map((item) => item.rewardId);
      const rewardNames = rewardIds.length
        ? await prisma.reward.findMany({ where: { programId: request.programId, id: { in: rewardIds } }, select: { id: true, name: true } })
        : [];
      const names = new Map(rewardNames.map((item) => [item.id, item.name]));
      const topRewards = grouped
        .map((item) => ({ id: item.rewardId, name: names.get(item.rewardId) ?? "Reward", redemptions: item._count._all, pointsBurned: item._sum.pointsSpent ?? 0 }))
        .sort((left, right) => right.redemptions - left.redemptions)
        .slice(0, 10);
      return reply.send({ data: {
        totalRedemptions,
        totalPointsBurned: pointTotals._sum.pointsSpent ?? 0,
        uniqueMembers: uniqueMembers.length,
        topRewards,
        pendingFulfillmentCount,
      } });
    },
  );

  app.get(
    "/admin/rewards/:id",
    { preHandler: [requireCapability("reward.view")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const reward = await prisma.reward.findFirst({
        where: { id, programId: request.programId, deletedAt: null },
        include: rewardInclude,
      });
      if (!reward) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      return reply.send({ data: reward });
    },
  );

  app.patch(
    "/admin/rewards/:id",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const body = rewardInputSchema.partial().parse(request.body);
      const existing = await prisma.reward.findFirst({
        where: { id, programId: request.programId, deletedAt: null },
        include: { pointPrices: true },
      });
      if (!existing) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      const acceptedPrices = body.pointPrices ?? existing.pointPrices;
      const creditPrice = body.creditPrice ?? existing.creditPrice ?? acceptedPrices[0]?.amount;
      await validatePrices(request.programId, acceptedPrices, body.rewardType ?? existing.rewardType);
      if ((body.pointPrices || body.creditPrice !== undefined) && acceptedPrices.some((price) => price.amount !== creditPrice)) throw new LoyaltyError("REWARD_UNIFIED_PRICE_REQUIRED", 400);
      const dates = availabilityDates({
        availableFrom:
          body.availableFrom === undefined
            ? existing.availableFrom?.toISOString()
            : body.availableFrom,
        availableUntil:
          body.availableUntil === undefined
            ? existing.availableUntil?.toISOString()
            : body.availableUntil,
      });
      const reward = await prisma.$transaction(async (tx) => {
        await lockLedger(tx, request.programId);
        // Code generation/attachment can enable issuance while this editor is
        // open. Check the committed state under the same lock as Redeem.
        const current = await tx.reward.findFirst({ where: { id, programId: request.programId, deletedAt: null } });
        if (!current) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
        if (body.rewardType && body.rewardType !== "VOUCHER" && await tx.coupon.count({ where: { rewardId: id } })) throw new LoyaltyError("VOUCHER_HAS_COUPON_CODES", 409);
        if (current.voucherCodesEnabled && body.voucherCodesEnabled === false && (body.rewardType ?? current.rewardType) === "VOUCHER") throw new LoyaltyError("VOUCHER_CODE_ISSUANCE_REQUIRED", 409);
        if (body.pointPrices) {
          await tx.rewardPointPrice.deleteMany({ where: { rewardId: id } });
          await tx.rewardPointPrice.createMany({
            data: body.pointPrices.map((price) => ({
              rewardId: id,
              programId: request.programId,
              pointTypeId: price.pointTypeId,
              amount: price.amount,
            })),
          });
        }
        return tx.reward.update({
          where: { id },
          data: {
            name: body.name,
            description: body.description,
            pointsCost: body.pointPrices ? creditPrice : undefined,
            creditPrice: body.pointPrices || body.creditPrice !== undefined ? creditPrice : undefined,
            rewardType: body.rewardType, faceValueMinor: body.faceValueMinor, currency: body.currency, deliveryInstructions: body.deliveryInstructions,
            voucherCodesEnabled: (body.rewardType ?? current.rewardType) === "VOUCHER" ? (current.rewardType !== "VOUCHER" ? true : body.voucherCodesEnabled) : false,
            stock: body.stock,
            imageUrl: body.imageUrl,
            category: body.category,
            tierRequired: body.tierRequired,
            ...dates,
            isActive: body.isActive,
          },
          include: rewardInclude,
        });
      });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, body);
      return reply.send({ data: reward });
    },
  );

  app.delete(
    "/admin/rewards/:id",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const changed = await prisma.reward.updateMany({
        where: { id, programId: request.programId },
        data: { deletedAt: new Date(), isActive: false },
      });
      if (changed.count !== 1) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, {
        operation: "DELETE",
        deleted: true,
        mode: "SOFT_DELETE",
      });
      return reply.status(204).send();
    },
  );

  app.post(
    "/admin/rewards/:id/archive",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      await prisma.reward.updateMany({
        where: { id, programId: request.programId },
        data: { isActive: false },
      });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, {
        operation: "ARCHIVE",
        isActive: false,
      });
      return reply.status(204).send();
    },
  );

  app.post(
    "/admin/rewards/:id/publish",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const prices = await prisma.rewardPointPrice.count({
        where: { rewardId: id, reward: { programId: request.programId } },
      });
      if (prices === 0) throw new LoyaltyError("REWARD_PRICE_REQUIRED", 409);
      const existing = await prisma.reward.findFirst({
        where: { id, programId: request.programId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      const reward = await prisma.reward.update({
        where: { id },
        data: { isActive: true },
        include: rewardInclude,
      });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, {
        operation: "PUBLISH",
        isActive: true,
      });
      return reply.send({ data: reward });
    },
  );

  app.post(
    "/admin/rewards/:id/restock",
    { preHandler: [requireCapability("reward.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const { qty } = z.object({ qty: z.number().int().positive() }).parse(request.body);
      const existing = await prisma.reward.findFirst({
        where: { id, programId: request.programId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
      const reward = await prisma.reward.update({
        where: { id },
        data: { stock: { increment: qty } },
        include: rewardInclude,
      });
      await audit(request.programId, request.actor, "UPDATE_REWARD", "reward", id, {
        operation: "RESTOCK",
        quantityAdded: qty,
        stockAfter: reward.stock,
      });
      return reply.send({ data: reward });
    },
  );

  app.get("/admin/rewards/redemptions", { preHandler: [requireCapability("reward.view")] }, async (request, reply) => {
    const query = redemptionHistoryQuery.parse(request.query);
    return reply.send({ data: await redemptionHistory(request.programId, query) });
  });

  app.get(
    "/admin/rewards/:id/redemptions",
    { preHandler: [requireCapability("reward.view")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const query = redemptionHistoryQuery.parse(request.query);
      return reply.send({ data: await redemptionHistory(request.programId, query, id) });
    },
  );

  done();
}
