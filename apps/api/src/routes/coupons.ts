import { CouponsService } from "@loyaltyos/coupons";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";

import { prisma } from "../db.js";
import { adaptCouponsMetrics, getBusinessMetrics } from "../lib/business-metrics.js";
import { audit } from "../lib/audit.js";
import { LoyaltyError } from "../lib/errors.js";
import { assertCapability } from "../lib/permissions.js";

const coupons = new CouponsService(prisma, adaptCouponsMetrics(getBusinessMetrics()));

const validateSchema = z.object({
  code: z.string().min(1),
  memberId: z.string().min(1),
  purchaseAmount: z.number().min(0).optional(),
  channel: z.string().optional(),
});

const redeemSchema = validateSchema;

async function assertCouponMember(request: FastifyRequest, requestedMemberId: string, write: boolean): Promise<void> {
  if (request.memberId) {
    if (request.memberId !== requestedMemberId) throw new LoyaltyError("FORBIDDEN", 403);
    return;
  }
  if (request.adminId) {
    await assertCapability(request, write ? "coupon.manage" : "coupon.view");
    return;
  }
  if (request.apiKeyScope === "SERVER" && request.actor.type === "API_KEY") return;
  throw new LoyaltyError("FORBIDDEN", 403);
}

export function couponsRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  // POST /coupons/validate — Validate a coupon without redeeming
  app.post("/coupons/validate", async (request, reply) => {
    const body = validateSchema.parse(request.body);
    await assertCouponMember(request, body.memberId, false);
    const result = await coupons.validate(body.code, {
      programId: request.programId,
      memberId: body.memberId,
      purchaseAmount: body.purchaseAmount,
      channel: body.channel,
    });
    return reply.send({ data: result });
  });

  // POST /coupons/redeem — Validate and redeem a coupon
  app.post("/coupons/redeem", async (request, reply) => {
    const body = redeemSchema.parse(request.body);
    await assertCouponMember(request, body.memberId, true);
    const coupon = await coupons.getByCode(request.programId, body.code);
    if (!coupon.isActive) throw new LoyaltyError("COUPON_INACTIVE", 409);
    const result = await prisma.$transaction(async tx => {
      const redeemed = await new CouponsService(tx).redeem(body.code, { programId: request.programId, memberId: body.memberId, purchaseAmount: body.purchaseAmount, channel: body.channel });
      await audit(request.programId, request.actor, "OTHER", "coupon_redemption", redeemed.redemptionId, { couponId: redeemed.couponId, memberId: body.memberId }, undefined, tx);
      return redeemed;
    }).catch(error => { if (error instanceof Error && error.name.startsWith("Coupon")) throw new LoyaltyError("VOUCHER_NOT_AVAILABLE", 409); throw error; });
    adaptCouponsMetrics(getBusinessMetrics()).recordRedeem(request.programId, result.discountAmount ?? 0);
    return reply.send({ data: result });
  });

  done();
}
