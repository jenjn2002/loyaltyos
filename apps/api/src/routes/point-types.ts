import type { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../db.js";
import { programBook } from "../lib/program-book.js";
import { audit } from "../lib/audit.js";
import { createdByForEntities } from "../lib/created-by.js";
import { LoyaltyError } from "../lib/errors.js";
import { notifyCreditAdjustment } from "../lib/member-notifications.js";
import { requireCapability } from "../lib/permissions.js";
import {
  POINT_EXPIRY_MODES,
  POINT_GIVE_SOURCES,
  POINT_TYPE_CODES,
  lockLedger,
  walletService,
} from "../lib/wallets.js";

const transferRuleSchema = z.object({
  destinationPointTypeId: z.string().min(1),
  sourceAmount: z.number().int().positive().default(1),
  destinationAmount: z.number().int().positive().default(1),
  isActive: z.boolean().default(true),
});

const pointTypeInputSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(POINT_TYPE_CODES, "Code must be 1-32 letters, numbers, hyphens or underscores")
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(120),
  unitLabel: z.string().trim().min(1).max(40),
  description: z.string().trim().max(500).nullable(),
  // Preset names and symbols are short, while uploaded icons are stored as
  // resized data URLs so the admin form can use the same storage path.
  icon: z.string().trim().max(500_000).nullable(),
  color: z.string().trim().max(32).nullable(),
  expiryMode: z.enum(POINT_EXPIRY_MODES),
  expiryDays: z.number().int().positive().nullable(),
  expiryOptionsDays: z.array(z.number().int().positive().max(36600)).max(20),
  fixedExpiryAt: z.string().datetime().nullable(),
  expiryWarningDays: z.array(z.number().int().nonnegative()).max(10),
  allowNegativeBalance: z.boolean(),
  allowManualAdjustment: z.boolean(),
  transferable: z.boolean(),
  redeemable: z.boolean(),
  exchangeable: z.boolean(),
  cashEligible: z.boolean(),
  bankEnabled: z.boolean(),
  giveEnabled: z.boolean(),
  giveSource: z.enum(POINT_GIVE_SOURCES),
  allowanceAmount: z.number().int().nonnegative().nullable(),
  allowanceCycleDays: z.number().int().positive().max(3660),
  allowanceCarryOver: z.boolean(),
  pairLimit: z.number().int().nonnegative().nullable(),
  pairLimitPeriodDays: z.number().int().positive().max(3660),
  requireGiveMessage: z.boolean(),
  allowMultiRecipient: z.boolean(),
  maxRecipients: z.number().int().positive().max(500),
  showOnMemberProfile: z.boolean(),
  showZeroBalance: z.boolean(),
  isPrimary: z.boolean(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  metadata: z.record(z.unknown()),
  transferRules: z.array(transferRuleSchema).max(100),
});

const patchPointTypeSchema = pointTypeInputSchema.partial();

type PointTypeInput = z.infer<typeof pointTypeInputSchema>;

function normalizePointType(input: PointTypeInput) {
  if (input.code === "P" && input.expiryOptionsDays.length === 0) throw new LoyaltyError("POINT_GRANT_EXPIRY_OPTIONS_REQUIRED", 400);
  if (!input.isActive && input.isPrimary)
    throw new LoyaltyError("POINT_PRIMARY_MUST_BE_ACTIVE", 400);
  if (input.expiryMode === "AFTER_DAYS" && !input.expiryDays)
    throw new LoyaltyError("POINT_EXPIRY_DAYS_REQUIRED", 400);
  if (input.expiryMode === "FIXED_DATE" && !input.fixedExpiryAt)
    throw new LoyaltyError("POINT_FIXED_EXPIRY_REQUIRED", 400);
  const duplicateDestinations = input.transferRules.some(
    (rule, index) =>
      input.transferRules.findIndex(
        (candidate) => candidate.destinationPointTypeId === rule.destinationPointTypeId,
      ) !== index,
  );
  if (duplicateDestinations) throw new LoyaltyError("POINT_DUPLICATE_TRANSFER_TARGET", 400);
  return {
    ...input,
    giveSource: "BALANCE",
    cashEligible: input.code === "P",
    exchangeable: false,
    allowNegativeBalance: false,
    requireGiveMessage: true,
    // Give is the only transfer capability exposed by LoyaltyOS today. Keep
    // the legacy storage flag synchronized so it cannot contradict the UI.
    transferable: input.giveEnabled,
    maxRecipients: input.allowMultiRecipient ? input.maxRecipients : 1,
    expiryDays: input.expiryMode === "AFTER_DAYS" ? input.expiryDays : null,
    fixedExpiryAt:
      input.expiryMode === "FIXED_DATE" && input.fixedExpiryAt
        ? new Date(input.fixedExpiryAt)
        : null,
    expiryWarningDays: [...new Set([...input.expiryWarningDays, ...(input.code === "P" ? [15] : [])])].sort((a, b) => b - a),
    expiryOptionsDays: [...new Set(input.expiryOptionsDays)].sort((a, b) => a - b),
  };
}

async function validateTransferTargets(
  tx: Prisma.TransactionClient,
  programId: string,
  transferRules: PointTypeInput["transferRules"],
) {
  if (transferRules.length === 0) return;
  // Disabled rules can refer to legacy destinations. Preserve them without
  // treating them as usable Give routes, but never allow cross-program IDs.
  const destinations = await tx.pointTypeDefinition.count({
    where: { programId, id: { in: transferRules.map((rule) => rule.destinationPointTypeId) } },
  });
  if (destinations !== transferRules.length) throw new LoyaltyError("POINT_TRANSFER_TARGET_NOT_FOUND", 404);
  const activeRules = transferRules.filter((rule) => rule.isActive);
  if (activeRules.some((rule) => rule.sourceAmount !== 1 || rule.destinationAmount !== 1)) throw new LoyaltyError("POINT_TRANSFER_RATIO_INVALID", 400);
  const activeDestinations = await tx.pointTypeDefinition.count({
    where: { programId, id: { in: activeRules.map((rule) => rule.destinationPointTypeId) }, code: "R", archivedAt: null },
  });
  if (activeDestinations !== activeRules.length) throw new LoyaltyError("POINT_TRANSFER_NOT_ALLOWED", 422);
}

async function replaceTransferRules(
  tx: Prisma.TransactionClient,
  programId: string,
  sourcePointTypeId: string,
  transferRules: PointTypeInput["transferRules"],
) {
  const normalizedRules = transferRules.map((rule) => ({
    ...rule,
    destinationPointTypeId:
      rule.destinationPointTypeId === "SELF" ? sourcePointTypeId : rule.destinationPointTypeId,
  }));
  if (
    new Set(normalizedRules.map((rule) => rule.destinationPointTypeId)).size !==
    normalizedRules.length
  ) {
    throw new LoyaltyError("POINT_DUPLICATE_TRANSFER_TARGET", 400);
  }
  await validateTransferTargets(tx, programId, normalizedRules);
  await tx.pointTransferRule.deleteMany({ where: { sourcePointTypeId } });
  if (normalizedRules.length > 0) {
    await tx.pointTransferRule.createMany({
      data: normalizedRules.map((rule) => ({
        programId,
        sourcePointTypeId,
        destinationPointTypeId: rule.destinationPointTypeId,
        sourceAmount: rule.sourceAmount,
        destinationAmount: rule.destinationAmount,
        isActive: rule.isActive,
      })),
    });
  }
}

function idempotencyKey(request: {
  headers: Record<string, string | string[] | undefined>;
}): string {
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string" || key.length < 8)
    throw new LoyaltyError("MISSING_IDEMPOTENCY_KEY", 400);
  return key;
}

export function pointTypesRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get("/point-types", async (request, reply) => {
    const pointTypes = await walletService.pointTypes(request.programId);
    return reply.send({
      data: pointTypes.filter((pointType) => pointType.isActive),
    });
  });

  app.get("/members/me/point-wallets", async (request, reply) => {
    if (!request.memberId) throw new LoyaltyError("UNAUTHORIZED", 401);
    return reply.send({
      data: await walletService.memberWallets(request.memberId, request.programId),
    });
  });

  app.get(
    "/admin/point-types/templates",
    { preHandler: [requireCapability("point_type.view")] },
    async (_request, reply) => {
      return reply.send({
        data: [
          {
            key: "credit-recognition",
            name: "Credit & Recognition (P/R)",
            description:
              "Creates configurable P and R point types with P→R and R→R transfer rules.",
          },
        ],
      });
    },
  );

  app.post(
    "/admin/point-types/templates/credit-recognition/apply",
    { preHandler: [requireCapability("point_type.manage")] },
    async (request, reply) => {
      const result = await walletService.applyCreditRecognitionTemplate(request.programId);
      await audit(
        request.programId,
        request.actor,
        "CONFIG_CHANGE",
        "point_type_template",
        "credit-recognition",
        { createdPointTypeIds: result.pointTypes.map((pointType) => pointType.id) },
      );
      return reply.status(201).send({ data: result });
    },
  );

  app.get(
    "/admin/point-types",
    { preHandler: [requireCapability("point_type.view")] },
    async (request, reply) => {
      const pointTypes = await walletService.pointTypes(request.programId, true);
      const creators = await createdByForEntities(
        request.programId,
        "point_type_definition",
        pointTypes.map((pointType) => pointType.id),
      );
      return reply.send({
        data: pointTypes.map((pointType) => ({
          ...pointType,
          createdBy: creators.get(pointType.id) ?? null,
        })),
      });
    },
  );

  app.post("/admin/point-types", { preHandler: [requireCapability("point_type.manage")] }, async () => { throw new LoyaltyError("ONLY_P_AND_R_CREDITS_SUPPORTED", 409); });

  app.post("/admin/point-types/:id/clone", { preHandler: [requireCapability("point_type.manage")] }, async () => { throw new LoyaltyError("ONLY_P_AND_R_CREDITS_SUPPORTED", 409); });

  app.patch(
    "/admin/point-types/:id",
    { preHandler: [requireCapability("point_type.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const patch = patchPointTypeSchema.parse(request.body);
      const existing = await prisma.pointTypeDefinition.findFirst({
        where: { id, programId: request.programId },
        include: { outgoingTransferRules: true },
      });
      if (!existing) throw new LoyaltyError("POINT_TYPE_NOT_FOUND", 404);
      const merged = normalizePointType({
        code: existing.code,
        name: patch.name ?? existing.name,
        unitLabel: patch.unitLabel ?? existing.unitLabel,
        description: patch.description === undefined ? existing.description : patch.description,
        icon: patch.icon === undefined ? existing.icon : patch.icon,
        color: patch.color === undefined ? existing.color : patch.color,
        expiryMode: existing.code === "P" ? "PER_GRANT" : "NEVER",
        expiryDays: patch.expiryDays === undefined ? existing.expiryDays : patch.expiryDays,
        expiryOptionsDays: patch.expiryOptionsDays ?? existing.expiryOptionsDays,
        fixedExpiryAt:
          patch.fixedExpiryAt === undefined
            ? (existing.fixedExpiryAt?.toISOString() ?? null)
            : patch.fixedExpiryAt,
        expiryWarningDays: patch.expiryWarningDays ?? existing.expiryWarningDays,
        allowNegativeBalance: patch.allowNegativeBalance ?? existing.allowNegativeBalance,
        allowManualAdjustment: patch.allowManualAdjustment ?? existing.allowManualAdjustment,
        transferable: patch.transferable ?? existing.transferable,
        redeemable: patch.redeemable ?? existing.redeemable,
        exchangeable: patch.exchangeable ?? existing.exchangeable,
        cashEligible: patch.cashEligible ?? existing.cashEligible,
        bankEnabled: true,
        giveEnabled: patch.giveEnabled ?? existing.giveEnabled,
        giveSource:
          patch.giveSource ?? (existing.giveSource as (typeof POINT_GIVE_SOURCES)[number]),
        allowanceAmount:
          patch.allowanceAmount === undefined ? existing.allowanceAmount : patch.allowanceAmount,
        allowanceCycleDays: patch.allowanceCycleDays ?? existing.allowanceCycleDays,
        allowanceCarryOver: patch.allowanceCarryOver ?? existing.allowanceCarryOver,
        pairLimit: patch.pairLimit === undefined ? existing.pairLimit : patch.pairLimit,
        pairLimitPeriodDays: patch.pairLimitPeriodDays ?? existing.pairLimitPeriodDays,
        requireGiveMessage: patch.requireGiveMessage ?? existing.requireGiveMessage,
        allowMultiRecipient: patch.allowMultiRecipient ?? existing.allowMultiRecipient,
        maxRecipients: patch.maxRecipients ?? existing.maxRecipients,
        showOnMemberProfile: patch.showOnMemberProfile ?? existing.showOnMemberProfile,
        showZeroBalance: patch.showZeroBalance ?? existing.showZeroBalance,
        isPrimary: patch.isPrimary ?? existing.isPrimary,
        sortOrder: patch.sortOrder ?? existing.sortOrder,
        isActive: patch.isActive ?? existing.isActive,
        metadata:
          patch.metadata ??
          (existing.metadata && typeof existing.metadata === "object"
            ? (existing.metadata as Record<string, unknown>)
            : {}),
        transferRules:
          patch.transferRules ??
          existing.outgoingTransferRules.map((rule) => ({
            destinationPointTypeId: rule.destinationPointTypeId,
            sourceAmount: rule.sourceAmount,
            destinationAmount: rule.destinationAmount,
            isActive: rule.isActive,
          })),
      });
      const pointType = await prisma.$transaction(async (tx) => {
        await lockLedger(tx, request.programId);
        if (merged.code !== existing.code) {
          const codeConflict = await tx.pointTypeDefinition.findFirst({
            where: { programId: request.programId, code: merged.code, id: { not: id } },
            select: { id: true },
          });
          if (codeConflict) throw new LoyaltyError("POINT_TYPE_CODE_EXISTS", 409);
        }
        if (merged.isPrimary) {
          await tx.pointTypeDefinition.updateMany({
            where: { programId: request.programId, isPrimary: true, NOT: { id } },
            data: { isPrimary: false },
          });
        }
        if (merged.code === "P") { const policy = await programBook(tx, request.programId); if (!merged.expiryOptionsDays.includes(policy.defaultPExpiryDays)) throw new LoyaltyError("DEFAULT_P_EXPIRY_STILL_IN_USE", 409); }
        const { transferRules, ...data } = merged;
        const updated = await tx.pointTypeDefinition.update({
          where: { id },
          data: { ...data, metadata: data.metadata as Prisma.InputJsonValue },
        });
        await replaceTransferRules(tx, request.programId, id, transferRules);
        if (!merged.isPrimary && existing.isPrimary) {
          const replacement = await tx.pointTypeDefinition.findFirst({
            where: {
              programId: request.programId,
              id: { not: id },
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
          } else if (updated.isActive) {
            return tx.pointTypeDefinition.update({
              where: { id },
              data: { isPrimary: true },
            });
          }
        }
        return updated;
      });
      await audit(
        request.programId,
        request.actor,
        "CONFIG_CHANGE",
        "point_type_definition",
        pointType.id,
        merged,
      );
      return reply.send({ data: pointType });
    },
  );

  app.delete("/admin/point-types/:id", { preHandler: [requireCapability("point_type.manage")] }, async () => { throw new LoyaltyError("BUILTIN_CREDIT_CANNOT_BE_DELETED", 409); });

  app.post(
    "/admin/point-types/:id/restore",
    { preHandler: [requireCapability("point_type.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const pointType = await prisma.pointTypeDefinition.findFirst({
        where: { id, programId: request.programId },
      });
      if (!pointType) throw new LoyaltyError("POINT_TYPE_NOT_FOUND", 404);
      const restored = await prisma.$transaction(async (tx) => {
        const primary = await tx.pointTypeDefinition.findFirst({
          where: { programId: request.programId, isPrimary: true, archivedAt: null },
          select: { id: true },
        });
        return tx.pointTypeDefinition.update({
          where: { id },
          data: { archivedAt: null, isActive: true, isPrimary: !primary },
        });
      });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "point_type_definition", id, {
        restored: true,
        isPrimary: restored.isPrimary,
      });
      return reply.send({ data: restored });
    },
  );

  app.post(
    "/admin/point-types/:id/adjust",
    { preHandler: [requireCapability("wallet.adjust")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const body = z
        .object({
          memberId: z.string().min(1),
          amount: z
            .number()
            .int()
            .refine((value) => value !== 0),
          reason: z.string().trim().min(1).max(500),
          expiresAt: z.string().datetime().optional(),
        })
        .parse(request.body);
      const transaction = await walletService.adjust(
        request.programId,
        body.memberId,
        { pointTypeId: id },
        body.amount,
        body.reason,
        request.actor,
        idempotencyKey(request),
        body.expiresAt ? new Date(body.expiresAt) : undefined,
      );
      await notifyCreditAdjustment(request.programId, body.memberId, id, transaction.amount, body.reason);
      return reply.status(201).send({ data: transaction });
    },
  );

  done();
}
