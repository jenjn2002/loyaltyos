import { randomInt } from "node:crypto";
import type { Coupon, Prisma, PrismaClient } from "@prisma/client";

import { createRepository } from "./repository.js";
import { couponCreateSchema, couponUpdateSchema, couponValiditySchema, generateCodesSchema } from "./schemas.js";
import type {
  CouponCreateInput,
  CouponUpdateInput,
  CouponValidateContext,
  GenerateCodesInput,
  RedeemResult,
  ValidateResult,
} from "./types.js";
import {
  CouponValidationError,
  CouponChannelError,
  CouponCodeDuplicateError,
  CouponExhaustedError,
  CouponExpiredError,
  CouponMemberLimitError,
  CouponMinPurchaseError,
  CouponNotFoundError,
  CouponNotStartedError,
} from "./types.js";

function generateCode(prefix: string, length: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code: string = prefix;
  for (let i = 0; i < length; i++) {
    code += chars.charAt(randomInt(chars.length));
  }
  return code;
}

export interface CouponsServiceMetrics {
  recordRedeem(programId: string, discountAmount: number): void;
  recordCreate(programId: string): void;
}

export class CouponsService {
  private repo: ReturnType<typeof createRepository>;
  private metrics?: CouponsServiceMetrics;

  constructor(private readonly client: PrismaClient | Prisma.TransactionClient, metrics?: CouponsServiceMetrics) {
    this.repo = createRepository(client);
    this.metrics = metrics;
  }

  async create(input: CouponCreateInput) {
    const parsed = couponCreateSchema.parse(input);
    const exists = await this.repo.checkCodeExists(parsed.programId, parsed.code);
    if (exists) {
      throw new CouponCodeDuplicateError(parsed.code);
    }
    const coupon = await this.repo.create(parsed);
    this.metrics?.recordCreate(parsed.programId);
    return coupon;
  }

  async update(id: string, input: CouponUpdateInput): Promise<Coupon> {
    if ("$transaction" in this.client) {
      return this.client.$transaction(tx => new CouponsService(tx).update(id, input));
    }
    await this.client.$queryRaw`SELECT id FROM "Coupon" WHERE id=${id} FOR UPDATE`;
    const parsed = couponUpdateSchema.parse(input);
    const coupon = await this.repo.findById(id);
    if (!coupon) throw new CouponNotFoundError(id);
    if (parsed.startsAt !== undefined || parsed.expiresAt !== undefined) {
      couponValiditySchema.parse({
        startsAt: parsed.startsAt === undefined ? coupon.startsAt : parsed.startsAt,
        expiresAt: parsed.expiresAt === undefined ? coupon.expiresAt : parsed.expiresAt,
      });
    }
    return this.repo.update(id, parsed);
  }

  async delete(id: string): Promise<void> {
    const coupon = await this.repo.findById(id);
    if (!coupon) throw new CouponNotFoundError(id);
    await this.repo.softDelete(id);
  }

  async getById(id: string) {
    const coupon = await this.repo.findById(id);
    if (!coupon) throw new CouponNotFoundError(id);
    return coupon;
  }

  async getByCode(programId: string, code: string) {
    const coupon = await this.repo.findByCode(programId, code);
    if (!coupon) throw new CouponNotFoundError(code);
    return coupon;
  }

  async list(
    programId: string,
    filters: { isActive?: boolean; mode?: string; page?: number; pageSize?: number; rewardId?: string; unassigned?: boolean },
  ) {
    const { items, total } = await this.repo.findMany(programId, filters);
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 20;
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async generateCodes(input: GenerateCodesInput): Promise<string[]> {
    const parsed = generateCodesSchema.parse(input);
    const { count, length, prefix = "" } = parsed;

    const codes: string[] = [];
    const attempts = count * 3;
    let attempt = 0;

    while (codes.length < count && attempt < attempts) {
      const code = generateCode(prefix, length);
      const exists = await this.repo.checkCodeExists(parsed.programId, code);
      if (!exists && !codes.includes(code)) {
        codes.push(code);
      }
      attempt++;
    }

    const inputs: CouponCreateInput[] = codes.map((code) => ({
      programId: parsed.programId,
      rewardId: parsed.rewardId,
      code,
      mode: "INDIVIDUAL",
      discountType: parsed.discountType,
      discountValue: parsed.discountValue,
      minPurchase: parsed.minPurchase,
      maxUses: parsed.maxUses,
      maxUsesPerMember: parsed.maxUsesPerMember,
      isStackable: parsed.isStackable,
      channels: parsed.channels,
      startsAt: parsed.startsAt,
      expiresAt: parsed.expiresAt,
    }));

    await this.repo.createMany(inputs);
    return codes;
  }

  async validate(code: string, context: CouponValidateContext): Promise<ValidateResult> {
    const coupon = await this.repo.findByCode(context.programId, code);
    if (!coupon) {
      return { valid: false, reason: "Coupon not found", coupon: null as never };
    }

    if (coupon.rewardId && (!coupon.assignedRedemption || coupon.assignedRedemption.memberId !== context.memberId))
      return { valid: false, reason: "Coupon is not assigned to this member", coupon: null as never };
    if (coupon.assignedRedemption && (coupon.assignedRedemption.fulfillmentStatus !== "PENDING" || (coupon.assignedRedemption.receiptSchedule?.status === "STOPPED" && coupon.assignedRedemption.receiptDecision !== "CONTINUE") || (coupon.assignedRedemption.receiptAt && coupon.assignedRedemption.receiptAt > new Date())))
      return { valid: false, reason: "Voucher is not available to use", coupon: null as never };

    if (coupon.isActive === false) return { valid: false, reason: "Coupon is inactive", coupon };

    const now = new Date();

    if (coupon.startsAt && coupon.startsAt > now) {
      throw new CouponNotStartedError(code);
    }

    if (coupon.expiresAt && coupon.expiresAt <= now) {
      throw new CouponExpiredError(code);
    }

    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      throw new CouponExhaustedError(code);
    }

    if (coupon.maxUsesPerMember) {
      const memberCount = await this.repo.countMemberRedemptions(coupon.id, context.memberId);
      if (memberCount >= coupon.maxUsesPerMember) {
        throw new CouponMemberLimitError(code, context.memberId);
      }
    }

    if (coupon.minPurchase && (context.purchaseAmount ?? 0) < coupon.minPurchase) {
      throw new CouponMinPurchaseError(code, coupon.minPurchase);
    }

    if (
      coupon.channels.length > 0 &&
      !coupon.channels.includes(context.channel ?? "")
    ) {
      throw new CouponChannelError(code, context.channel ?? "");
    }

    let discountAmount: number | undefined;
    if (coupon.discountType === "PERCENTAGE" && coupon.discountValue) {
      discountAmount = Math.round((context.purchaseAmount ?? 0) * (coupon.discountValue / 100));
    } else if (coupon.discountType === "FIXED" && coupon.discountValue) {
      discountAmount = coupon.discountValue;
    }

    return {
      valid: true,
      coupon,
      discountAmount,
    };
  }

  async redeem(code: string, context: CouponValidateContext): Promise<RedeemResult> {
    if ("$transaction" in this.client) {
      const result = await this.client.$transaction(tx => new CouponsService(tx).redeem(code, context));
      this.metrics?.recordRedeem(context.programId, result.discountAmount ?? 0);
      return result;
    }
    await this.client.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${context.programId}))::text`;
    await this.client.$queryRaw`SELECT id FROM "Coupon" WHERE "programId"=${context.programId} AND code=${code} FOR UPDATE`;
    const validation = await this.validate(code, context);
    if (!validation.valid) {
      throw new CouponValidationError(validation.reason ?? "Coupon validation failed");
    }

    const redemptionId = await this.repo.recordRedemption(validation.coupon.id, context.memberId);

    await this.repo.incrementUsedCount(validation.coupon.id);

    if (validation.coupon.assignedRedemptionId) {
      await this.client.rewardRedemption.update({ where: { id: validation.coupon.assignedRedemptionId }, data: { fulfillmentStatus: "FULFILLED", fulfilledAt: new Date() } });
    }
    this.metrics?.recordRedeem(validation.coupon.programId, validation.discountAmount ?? 0);

    return {
      redemptionId,
      couponId: validation.coupon.id,
      memberId: context.memberId,
      discountValue: validation.coupon.discountValue ?? undefined,
      discountAmount: validation.discountAmount,
    };
  }

  async stats(id: string) {
    const coupon = await this.repo.findById(id);
    if (!coupon) throw new CouponNotFoundError(id);

    return {
      id: coupon.id,
      code: coupon.code,
      usedCount: coupon.usedCount,
      maxUses: coupon.maxUses,
      remaining: coupon.maxUses ? coupon.maxUses - coupon.usedCount : null,
      isActive:
        coupon.isActive !== false &&
        coupon.deletedAt === null &&
        (!coupon.startsAt || coupon.startsAt <= new Date()) &&
        (!coupon.expiresAt || coupon.expiresAt >= new Date()),
    };
  }
}
