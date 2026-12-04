import { CouponsService } from "@loyaltyos/coupons";
import type { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../../db.js";
import { adaptCouponsMetrics, getBusinessMetrics } from "../../lib/business-metrics.js";
import { LoyaltyError } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { createdByForEntities } from "../../lib/created-by.js";
import { lockLedger } from "../../lib/wallets.js";

const coupons = new CouponsService(prisma, adaptCouponsMetrics(getBusinessMetrics()));

async function enableVoucherCodes(tx: Prisma.TransactionClient, programId: string, rewardId?: string) {
  if (!rewardId) return;
  await lockLedger(tx, programId);
  const reward = await tx.reward.findFirst({ where: { id: rewardId, programId, rewardType: "VOUCHER", deletedAt: null } });
  if (!reward) throw new LoyaltyError("REWARD_NOT_FOUND", 404);
  await tx.reward.update({ where: { id: rewardId }, data: { voucherCodesEnabled: true } });
}

const createSchema = z.object({
  rewardId: z.string().min(1).optional(),
  code: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/),
  mode: z.enum(["SHARED", "INDIVIDUAL", "LIMITED"]),
  discountType: z.enum([
    "PERCENTAGE",
    "FIXED",
    "FREE_PRODUCT",
    "FREE_SHIPPING",
    "EXTRA_POINTS",
    "EXPERIENCE",
  ]),
  discountValue: z.number().min(0).optional(),
  minPurchase: z.number().int().min(0).optional(),
  maxUses: z.number().int().min(1).optional(),
  maxUsesPerMember: z.number().int().min(1).optional(),
  isStackable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  channels: z.array(z.string().min(1)).optional(),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
});

const updateSchema = createSchema.partial().extend({
  maxUses: z.number().int().min(1).nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
});

const generateSchema = z.object({
  rewardId: z.string().min(1).optional(),
  prefix: z.string().max(10).optional(),
  count: z.number().int().min(1).max(10000),
  length: z.number().int().min(6).max(20).optional(),
  discountType: z.enum([
    "PERCENTAGE",
    "FIXED",
    "FREE_PRODUCT",
    "FREE_SHIPPING",
    "EXTRA_POINTS",
    "EXPERIENCE",
  ]),
  discountValue: z.number().min(0).optional(),
  minPurchase: z.number().int().min(0).optional(),
  maxUses: z.number().int().min(1).optional(),
  maxUsesPerMember: z.number().int().min(1).optional(),
  isStackable: z.boolean().optional(),
  channels: z.array(z.string().min(1)).optional(),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
});

export function adminCouponsRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  // POST /admin/coupons — Create coupon
  app.post("/admin/coupons", async (request, reply) => {
    const body = createSchema.parse(request.body);
    const programId = request.programId || (request.headers["x-program-id"] as string);
    const coupon = await prisma.$transaction(async tx => {
      await enableVoucherCodes(tx, programId, body.rewardId);
      const created = await new CouponsService(tx).create({
        ...body,
        ...(body.rewardId ? { mode: "INDIVIDUAL" as const, maxUses: 1, maxUsesPerMember: 1 } : {}),
        programId,
      });
      await audit(programId, request.actor, "CONFIG_CHANGE", "coupon", created.id, {
        created: true,
        code: created.code,
        ...(body.rewardId ? { rewardId: body.rewardId, voucherCodesEnabled: true } : {}),
      }, undefined, tx);
      return created;
    });
    adaptCouponsMetrics(getBusinessMetrics()).recordCreate(programId);
    return reply.status(201).send({ data: coupon });
  });

  // POST /admin/coupons/generate — Generate bulk codes
  app.post("/admin/coupons/generate", async (request, reply) => {
    const body = generateSchema.parse(request.body);
    const programId = request.programId || (request.headers["x-program-id"] as string);
    const codes = await prisma.$transaction(async tx => {
      await enableVoucherCodes(tx, programId, body.rewardId);
      const generated = await new CouponsService(tx).generateCodes({
        ...body,
        ...(body.rewardId ? { maxUses: 1, maxUsesPerMember: 1 } : {}),
        programId,
      });
      await audit(programId, request.actor, "CONFIG_CHANGE", "coupon_generation", null, {
        count: generated.length,
        prefix: body.prefix ?? "",
        ...(body.rewardId ? { rewardId: body.rewardId, voucherCodesEnabled: true } : {}),
      }, undefined, tx);
      return generated;
    }, { timeout: 60000 });
    return reply.status(201).send({ data: codes });
  });

  // GET /admin/coupons — List coupons
  app.get("/admin/coupons", async (request, reply) => {
    const query = z
      .object({
        rewardId: z.string().min(1).optional(),
        unassigned: z.enum(["true", "false"]).optional().transform(v => v === "true"),
        page: z.coerce.number().int().min(1).optional().default(1),
        pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
        isActive: z
          .enum(["true", "false"])
          .optional()
          .transform((v) => {
            if (v === "true") return true;
            if (v === "false") return false;
            return undefined;
          }),
        mode: z.enum(["SHARED", "INDIVIDUAL", "LIMITED"]).optional(),
      })
      .parse(request.query);

    const programId = request.programId || (request.headers["x-program-id"] as string);
    const result = await coupons.list(programId, query);
    const creators = await createdByForEntities(
      programId,
      "coupon",
      result.items.map((coupon) => coupon.id),
    );
    return reply.send({
      data: {
        ...result,
        items: result.items.map((coupon) => ({ ...coupon, createdBy: creators.get(coupon.id) ?? null })),
      },
    });
  });

  // GET /admin/coupons/:id — Get coupon by id
  app.get("/admin/coupons/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);

    const coupon = await coupons.getById(id);
    if (coupon.programId !== request.programId) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Coupon not found" } });
    return reply.send({ data: coupon });
  });

  // PATCH /admin/coupons/:id — Update coupon
  app.patch("/admin/coupons/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = updateSchema.parse(request.body);
    const coupon = await prisma.$transaction(async tx => {
      await lockLedger(tx, request.programId);
      const service = new CouponsService(tx);
      const existing = await service.getById(id);
      if (existing.programId !== request.programId) throw new LoyaltyError("NOT_FOUND", 404);
      if (existing.rewardId) { body.maxUses = 1; body.maxUsesPerMember = 1; }
      const updated = await service.update(id, body);
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "coupon", id, body, undefined, tx);
      return updated;
    });
    return reply.send({ data: coupon });
  });

  // DELETE /admin/coupons/:id — Soft delete coupon
  app.delete("/admin/coupons/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const existing = await coupons.getById(id);
    if (existing.programId !== request.programId) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Coupon not found" } });
    await coupons.delete(id);
    await audit(request.programId, request.actor, "CONFIG_CHANGE", "coupon", id, { isActive: false });
    return reply.status(204).send();
  });

  // GET /admin/coupons/:id/stats — Usage statistics
  app.get("/admin/coupons/:id/stats", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const coupon = await coupons.getById(id);
    if (coupon.programId !== request.programId) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Coupon not found" } });
    const stats = await coupons.stats(id);
    return reply.send({ data: stats });
  });

  done();
}
