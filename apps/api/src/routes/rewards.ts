import { CouponsService } from "@loyaltyos/coupons";
import { rewardListQuerySchema, RewardsService } from "@loyaltyos/rewards";
import type { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../db.js";
import { audit } from "../lib/audit.js";
import { adaptCouponsMetrics, getBusinessMetrics } from "../lib/business-metrics.js";
import { LoyaltyError } from "../lib/errors.js";
import { notificationsService } from "../lib/notifications-setup.js";
import { currentCreditValue, programBook, redemptionSchedule } from "../lib/program-book.js";
import { lockLedger, walletService } from "../lib/wallets.js";

const rewards = new RewardsService(prisma);

async function pricesForRewards(rewardIds: string[]) {
  const prices = await prisma.rewardPointPrice.findMany({
    where: {
      rewardId: { in: rewardIds },
      pointType: { isActive: true, archivedAt: null, redeemable: true },
    },
    include: {
      pointType: {
        select: { id: true, code: true, name: true, unitLabel: true, color: true },
      },
    },
    orderBy: { pointType: { sortOrder: "asc" } },
  });
  const byReward = new Map<string, typeof prices>();
  for (const price of prices) {
    const group = byReward.get(price.rewardId) ?? [];
    group.push(price);
    byReward.set(price.rewardId, group);
  }
  return byReward;
}

async function availableVoucherCounts(programId: string, items: Array<{ id: string; voucherCodesEnabled?: boolean }>) {
  const ids = items.filter(reward => reward.voucherCodesEnabled).map(reward => reward.id);
  if (!ids.length) return new Map<string, number>();
  const schedule = redemptionSchedule(await programBook(prisma, programId));
  const now = new Date(), usableAt = schedule.receiptAt && schedule.receiptAt > now ? schedule.receiptAt : now;
  const counts = await prisma.coupon.groupBy({ by: ["rewardId"], where: {
    programId, rewardId: { in: ids }, assignedRedemptionId: null, usedCount: 0, deletedAt: null, isActive: true,
    AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: usableAt } }] }, { OR: [{ expiresAt: null }, { expiresAt: { gt: usableAt } }] }],
  }, _count: { _all: true } });
  return new Map(counts.flatMap(row => row.rewardId ? [[row.rewardId, row._count._all] as const] : []));
}

export function rewardsRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get("/rewards/categories", async (request, reply) => {
    const rows = await prisma.reward.findMany({
      where: {
        programId: request.programId,
        deletedAt: null,
        isActive: true,
        category: { not: null },
      },
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" },
    });
    return reply.send({ data: rows.flatMap((row) => (row.category ? [row.category] : [])) });
  });

  app.get("/rewards", async (request, reply) => {
    const query = rewardListQuerySchema.parse(request.query);
    const rewardIds = query.ids?.split(",").filter(Boolean);
    if (rewardIds && rewardIds.length > 500) throw new LoyaltyError("REWARD_ID_FILTER_TOO_LARGE", 400);
    const now = new Date();
    const where: Prisma.RewardWhereInput = {
      programId: request.programId,
      deletedAt: null,
      isActive: query.isActive ?? true,
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gt: now } }] },
      ],
      ...(query.category ? { category: query.category } : {}),
      ...(query.search ? { OR: [
        { name: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
        { category: { contains: query.search, mode: "insensitive" } },
      ] } : {}),
      ...(rewardIds ? { id: { in: rewardIds } } : {}),
      ...(query.tierRequired ? { tierRequired: query.tierRequired } : {}),
      ...(query.minPoints !== undefined || query.maxPoints !== undefined
        ? {
            pointsCost: {
              ...(query.minPoints !== undefined ? { gte: query.minPoints } : {}),
              ...(query.maxPoints !== undefined ? { lte: query.maxPoints } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      prisma.reward.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.reward.count({ where }),
    ]);
    const prices = await pricesForRewards(items.map((reward) => reward.id));
    const voucherCounts = await availableVoucherCounts(request.programId, items);
    return reply.send({
      data: {
        items: items.map((reward) => ({
          ...reward,
          ...(reward.voucherCodesEnabled ? { stock: Math.min(reward.stock ?? Infinity, voucherCounts.get(reward.id) ?? 0), voucherCodesAvailable: voucherCounts.get(reward.id) ?? 0 } : {}),
          pointPrices: prices.get(reward.id) ?? [],
        })),
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  });

  app.get("/rewards/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const reward = await rewards.detail(id);
    if (reward.programId !== request.programId) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
    const prices = (await pricesForRewards([id])).get(id) ?? [];
    const wallets = request.memberId
      ? await walletService.memberWallets(request.memberId, request.programId)
      : [];
    const walletByType = new Map(wallets.map((wallet) => [wallet.pointTypeId, wallet]));
    let tierEligible = true;
    let tierReason: string | undefined;
    if (request.memberId && reward.tierRequired) {
      const [requiredTier, memberTier] = await Promise.all([
        prisma.tier.findFirst({
          where: { programId: request.programId, name: reward.tierRequired },
          select: { rank: true },
        }),
        prisma.memberTier.findFirst({
          where: { memberId: request.memberId, downgradedAt: null },
          include: { tier: { select: { name: true, rank: true } } },
          orderBy: { tier: { rank: "desc" } },
        }),
      ]);
      tierEligible = Boolean(requiredTier && memberTier && memberTier.tier.rank >= requiredTier.rank);
      if (!tierEligible) tierReason = `Tier \"${reward.tierRequired}\" required`;
    }
    const [policy, creditValue] = await Promise.all([programBook(prisma, request.programId), currentCreditValue(prisma, request.programId)]);
    const cash = reward.rewardType === "CASH";
    const acceptedPrices = cash ? prices.filter((price) => price.pointType.code === "P") : prices;
    const schedule = redemptionSchedule(policy);
    const voucherCounts = await availableVoucherCounts(request.programId, [reward]);
    return reply.send({
      data: {
        ...reward,
        ...(reward.voucherCodesEnabled ? { stock: Math.min(reward.stock ?? Infinity, voucherCounts.get(reward.id) ?? 0), voucherCodesAvailable: voucherCounts.get(reward.id) ?? 0 } : {}),
        creditValue: creditValue ? { id: creditValue.id, valueMinor: creditValue.valueMinor, currency: creditValue.currency, effectiveAt: creditValue.effectiveAt } : null, schedule, maximumCashCredits: policy.maximumCashCredits,
        cashValueMinor: cash && creditValue && reward.creditPrice ? creditValue.valueMinor * reward.creditPrice : null,
        ...(request.memberId ? { eligible: tierEligible, ...(tierReason ? { reason: tierReason } : {}) } : {}),
        pointPrices: acceptedPrices.map((price) => ({
          ...price,
          availableBalance: walletByType.get(price.pointTypeId)?.balance ?? 0,
          eligible: tierEligible && (walletByType.get(price.pointTypeId)?.balance ?? 0) >= price.amount,
        })),
      },
    });
  });

  app.get("/members/me/reward-redemptions", async (request, reply) => {
    if (!request.memberId) throw new LoyaltyError("UNAUTHORIZED", 401);
    const query = z.object({
      view: z.enum(["active", "history"]).default("active"),
      status: z.enum(["FULFILLED", "CANCELLED"]).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10),
    }).parse(request.query);
    const where: Prisma.RewardRedemptionWhereInput = {
      memberId: request.memberId,
      fulfillmentStatus: query.view === "active"
        ? "PENDING"
        : query.status ?? { in: ["FULFILLED", "CANCELLED"] },
      reward: { programId: request.programId },
    };
    const [items, total] = await Promise.all([
      prisma.rewardRedemption.findMany({
        where,
        orderBy: { redeemedAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          rewardId: true,
          pointTypeId: true,
          voucherCoupon: { select: { code: true, discountType: true, discountValue: true, minPurchase: true, channels: true, isStackable: true, isActive: true, deletedAt: true, startsAt: true, expiresAt: true, usedCount: true } },
          pointsSpent: true,
          fulfillmentStatus: true,
          redeemedAt: true,
          fulfilledAt: true,
          cancelledAt: true,
          receiptDecision: true, receiptSchedule: { select: { status: true } },
          payments: { include: { pointType: { select: { code: true, name: true, unitLabel: true } } } },
          documentNumber: true, cashValueMinor: true, currency: true, receiptAt: true, metadata: true,
          pointType: { select: { code: true, name: true, unitLabel: true } },
          reward: { select: { name: true, description: true } },
        },
      }),
      prisma.rewardRedemption.count({ where }),
    ]);
    return reply.send({
      data: {
        items: items.map((item) => {
          const metadata = item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
            ? item.metadata as Record<string, unknown>
            : {};
          return {
            ...item,
            voucherCoupon: item.voucherCoupon ? { ...item.voucherCoupon, isActive: item.voucherCoupon.isActive && !item.voucherCoupon.deletedAt } : null,
            cashValueMinor: item.cashValueMinor == null ? null : Number(item.cashValueMinor),
            reward: {
              ...item.reward,
              name: typeof metadata.rewardName === "string" ? metadata.rewardName : item.reward.name,
              rewardType: typeof metadata.rewardType === "string" ? metadata.rewardType : null,
              faceValueMinor: typeof metadata.faceValueMinor === "number" ? metadata.faceValueMinor : null,
              deliveryInstructions: typeof metadata.deliveryInstructions === "string" ? metadata.deliveryInstructions : null,
            },
          };
        }),
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  });

  app.post("/members/me/reward-redemptions/:id/use", async (request, reply) => {
    if (!request.memberId) throw new LoyaltyError("UNAUTHORIZED", 401);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const context = z.object({ purchaseAmount: z.number().min(0).optional(), channel: z.string().optional() }).parse(request.body ?? {});
    let couponDiscount: number | undefined;
    await prisma.$transaction(async (tx) => {
      await lockLedger(tx, request.programId);
      const redemption = await tx.rewardRedemption.findFirst({where:{id,memberId:request.memberId!,reward:{programId:request.programId}},include:{receiptSchedule:true}});
      if (!redemption || (redemption.receiptSchedule?.status === "STOPPED" && redemption.receiptDecision !== "CONTINUE")) throw new LoyaltyError("RECEIPT_AWAITING_ADMIN_DECISION",409);
      const coupon = await tx.coupon.findFirst({ where: { assignedRedemptionId: id, programId: request.programId } });
      if (coupon) {
        try { const used = await new CouponsService(tx).redeem(coupon.code, { programId: request.programId, memberId: request.memberId!, ...context }); couponDiscount = used.discountAmount ?? 0; }
        catch (error) { if (error instanceof Error && error.name.startsWith("Coupon")) throw new LoyaltyError("VOUCHER_NOT_AVAILABLE", 409); throw error; }
        await audit(request.programId, { type: "MEMBER", id: request.memberId! }, "OTHER", "reward_redemption", id, { used: true, couponId: coupon.id }, undefined, tx);
        return;
      }
      const changed = await tx.rewardRedemption.updateMany({ where: { id, memberId: request.memberId!, reward: { programId: request.programId }, fulfillmentStatus: "PENDING", OR: [{ receiptAt: null }, { receiptAt: { lte: new Date() } }] }, data: { fulfillmentStatus: "FULFILLED", fulfilledAt: new Date() } });
      if (!changed.count) throw new LoyaltyError("REWARD_NOT_AVAILABLE_TO_USE", 409);
      await audit(request.programId, { type: "MEMBER", id: request.memberId! }, "OTHER", "reward_redemption", id, { used: true }, undefined, tx);
    });
    if (couponDiscount !== undefined) adaptCouponsMetrics(getBusinessMetrics()).recordRedeem(request.programId, couponDiscount);
    return reply.send({ data: { id, used: true } });
  });

  app.post(
    "/rewards/:id/redeem",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { id } = z.object({ id: z.string() }).parse(request.params);
      const body = z.object({ creditValueVersionId: z.string().min(1).optional(), pointTypeId: z.string().min(1).optional(), payments: z.array(z.object({ pointTypeId: z.string().min(1), amount: z.number().int().positive() })).min(1).max(2).optional() }).refine((value) => Boolean(value.pointTypeId) !== Boolean(value.payments), "Choose a wallet or split payments").parse(request.body);
      if (!request.memberId) throw new LoyaltyError("UNAUTHORIZED", 401);
      const requestKey = request.headers["idempotency-key"];
      if (typeof requestKey !== "string" || requestKey.length < 8)
        throw new LoyaltyError("MISSING_IDEMPOTENCY_KEY", 400);
      const result = await walletService.redeemReward(
        id,
        request.memberId,
        request.programId,
        body.payments ?? body.pointTypeId!,
        requestKey,
        body.creditValueVersionId,
      );
      if (!result.idempotent && result.redemption) {
        const member = await prisma.member.findFirst({
          where: { id: request.memberId, programId: request.programId },
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            locale: true,
            program: { select: { defaultLocale: true } },
          },
        });
        try {
          const [reward, pointTypes] = await Promise.all([
            prisma.reward.findFirst({ where: { id, programId: request.programId }, select: { id: true, name: true } }),
            prisma.pointTypeDefinition.findMany({ where: { id: { in: result.redemption.payments.map((payment) => payment.pointTypeId) }, programId: request.programId }, select: { id: true, code: true, name: true, unitLabel: true } }),
          ]);
          const payments = result.redemption.payments.map((payment) => ({ pointTypeId: payment.pointTypeId, amount: payment.amount, name: pointTypes.find((type) => type.id === payment.pointTypeId)?.name ?? "credits" }));
          const pointType = payments.length === 1 ? pointTypes[0] : { code: "CREDIT", name: "credits", unitLabel: "credits" };
          await notificationsService.sendTrigger(
            request.programId,
            "credit.redeemed",
            request.memberId,
            {
              member,
              rewardId: id,
              reward,
              pointType,
              amount: result.redemption.pointsSpent,
              pointTypeId: result.redemption.pointTypeId,
              payments,
              creditBreakdown: payments.map((payment) => `${payment.amount} ${payment.name}`).join(" + "),
              _locale: member?.locale ?? member?.program.defaultLocale ?? "en-US",
            },
          );
        } catch (error) {
          request.log.warn({ err: error, rewardId: id, memberId: request.memberId }, "Failed to notify reward redemption");
        }
      }
      return reply.status(result.idempotent ? 200 : 201).send({ data: result });
    },
  );

  done();
}
