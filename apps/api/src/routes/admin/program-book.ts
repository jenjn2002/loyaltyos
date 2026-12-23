import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { requireCapability } from "../../lib/permissions.js";
import { COMPANY_TIMEZONE, currentCreditValue, programBook, redemptionSchedule } from "../../lib/program-book.js";
import { lockLedger, walletService } from "../../lib/wallets.js";

const policySchema = z.object({
  timezone: z.literal(COMPANY_TIMEZONE).optional().default(COMPANY_TIMEZONE),
  yearlyGiveCapP: z.number().int().nonnegative().nullable(),
  yearlyGiveCapR: z.number().int().nonnegative().nullable(),
  maximumCashCredits: z.number().int().nonnegative().nullable(),
  defaultPExpiryDays: z.number().int().positive().max(36600),
  redemptionCycleMonths: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
  redemptionAnchorDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const date = new Date(`${value}T00:00:00Z`); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; }).nullable(),
  receiptDayOfCycle: z.number().int().positive().max(366).nullable(),
  announcement: z.string().trim().max(2000).nullable(),
}).refine((value) => !value.redemptionCycleMonths || Boolean(value.redemptionAnchorDate && value.receiptDayOfCycle), "Set the cycle start and receipt day").refine((value) => !value.redemptionCycleMonths || !value.receiptDayOfCycle || value.receiptDayOfCycle <= 31*value.redemptionCycleMonths, "Receipt day must be within the cycle");

const walletPolicySchema = z.object({
  code: z.enum(["P", "R"]),
  giveEnabled: z.boolean(),
  redeemable: z.boolean(),
  allowanceAmount: z.number().int().nonnegative().max(2147483647).nullable(),
  allowanceCycleDays: z.number().int().positive().max(3660),
  pairLimit: z.number().int().nonnegative().max(2147483647).nullable(),
  pairLimitPeriodDays: z.number().int().positive().max(3660),
  maxRecipients: z.number().int().positive().max(500),
  expiryOptionsDays: z.array(z.number().int().positive().max(36600)).min(1).max(20).optional(),
  expiryWarningDays: z.array(z.number().int().nonnegative().max(36600)).max(10).optional(),
}).strict().refine(value => value.code !== "R" || (value.expiryOptionsDays === undefined && value.expiryWarningDays === undefined), "R-credit does not have an expiry policy");

const programBookSchema = z.object({
  policy: policySchema,
  wallets: z.array(walletPolicySchema).length(2).refine(wallets => new Set(wallets.map(wallet => wallet.code)).size === 2, "Configure P-credit and R-credit once each"),
});

export function programBookRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get("/admin/program-book", { preHandler: [requireCapability("point_type.view")] }, async (request, reply) => {
    const { versionsPage, versionsPageSize } = z.object({
      versionsPage: z.coerce.number().int().min(1).max(1000000).default(1),
      versionsPageSize: z.coerce.number().int().min(1).max(100).default(10),
    }).parse(request.query);
    const now = new Date();
    const [policy, history, wallets] = await Promise.all([
      programBook(prisma, request.programId),
      prisma.$transaction(async tx => {
        const where = { programId: request.programId };
        const total = await tx.creditValueVersion.count({ where });
        const totalPages = Math.max(1, Math.ceil(total / versionsPageSize));
        const page = Math.min(versionsPage, totalPages);
        const versions = await tx.creditValueVersion.findMany({ where, orderBy: { effectiveAt: "desc" }, skip: (page - 1) * versionsPageSize, take: versionsPageSize });
        const creditValue = await currentCreditValue(tx, request.programId, now);
        return { versions, creditValue, pagination: { page, pageSize: versionsPageSize, total, totalPages } };
      }, { isolationLevel: "RepeatableRead" }),
      walletService.pointTypes(request.programId, true),
    ]);
    // Compare against the actual active version, even when it is on another page.
    const versions = history.versions.map(version => ({ ...version, status: version.effectiveAt > now ? "SCHEDULED" : version.id === history.creditValue?.id ? "ACTIVE" : "ENDED" }));
    return reply.send({ data: { policy, creditValue: history.creditValue, versions, versionsPagination: history.pagination, wallets } });
  });

  app.put("/admin/program-book", { preHandler: [requireCapability("point_type.manage")] }, async (request, reply) => {
    const body = programBookSchema.parse(request.body);
    const policy = await prisma.$transaction(async tx => {
      await lockLedger(tx, request.programId);
      const currentWallets = await tx.pointTypeDefinition.findMany({ where: { programId: request.programId, code: { in: ["P", "R"] }, archivedAt: null } });
      const p = currentWallets.find(wallet => wallet.code === "P"), r = currentWallets.find(wallet => wallet.code === "R");
      if (!p || !r) throw new LoyaltyError("POINT_TYPE_NOT_FOUND", 404);
      const pInput = body.wallets.find(wallet => wallet.code === "P")!;
      const expiryOptions = [...new Set(pInput.expiryOptionsDays ?? p.expiryOptionsDays)].sort((a,b) => a-b);

      const beforePolicy = await programBook(tx, request.programId);
      const updatedWallets = [];
      for (const input of body.wallets) {
        const current = input.code === "P" ? p : r;
        const { code, expiryOptionsDays: _options, expiryWarningDays: _warnings, maxRecipients, ...settings } = input;
        const warningDays = code === "P" ? z.array(z.number().int().nonnegative()).max(10).parse([...new Set([15, ...(input.expiryWarningDays ?? current.expiryWarningDays)])]) : [];
        updatedWallets.push(await tx.pointTypeDefinition.update({ where: { id: current.id }, data: {
          ...settings, transferable: input.giveEnabled, allowMultiRecipient: maxRecipients > 1, maxRecipients,
          ...(code === "P" ? { expiryOptionsDays: expiryOptions, expiryWarningDays: warningDays.sort((a,b) => b-a) } : {}),
        } }));
        // The only permitted Give destinations/ratio are fixed by the Rule Book.
        // Disabled legacy rules remain untouched when Give stays disabled.
        if (input.giveEnabled) {
          await tx.pointTransferRule.updateMany({ where: { sourcePointTypeId: current.id, destinationPointTypeId: { not: r.id }, isActive: true }, data: { isActive: false } });
          await tx.pointTransferRule.upsert({
            where: { sourcePointTypeId_destinationPointTypeId: { sourcePointTypeId: current.id, destinationPointTypeId: r.id } },
            create: { programId: request.programId, sourcePointTypeId: current.id, destinationPointTypeId: r.id, sourceAmount: 1, destinationAmount: 1, isActive: true },
            update: { sourceAmount: 1, destinationAmount: 1, isActive: true },
          });
        }
      }
      const updated = await tx.creditProgramPolicy.upsert({ where: { programId: request.programId }, create: { programId: request.programId, ...body.policy }, update: body.policy });
      const projection = (wallet: typeof p) => ({ code: wallet.code, giveEnabled: wallet.giveEnabled, redeemable: wallet.redeemable, allowanceAmount: wallet.allowanceAmount, allowanceCycleDays: wallet.allowanceCycleDays, pairLimit: wallet.pairLimit, pairLimitPeriodDays: wallet.pairLimitPeriodDays, maxRecipients: wallet.maxRecipients, expiryOptionsDays: wallet.expiryOptionsDays, expiryWarningDays: wallet.expiryWarningDays });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "program_book", request.programId,
        { before: { policy: beforePolicy, wallets: currentWallets.map(projection) }, after: { policy: updated, wallets: updatedWallets.map(projection) } }, undefined, tx);
      return updated;
    });
    return reply.send({ data: policy });
  });
  app.get("/credit-policy", async (request, reply) => {
    const [policy, creditValue] = await Promise.all([programBook(prisma, request.programId), currentCreditValue(prisma, request.programId)]);
    return reply.send({ data: { policy, creditValue: creditValue ? { id: creditValue.id, valueMinor: creditValue.valueMinor, currency: creditValue.currency, effectiveAt: creditValue.effectiveAt } : null, schedule: redemptionSchedule(policy) } });
  });
  app.get("/admin/credit-policy", { preHandler: [requireCapability("point_type.view")] }, async (request, reply) => {
    const [policy, creditValue, versions] = await Promise.all([programBook(prisma, request.programId), currentCreditValue(prisma, request.programId), prisma.creditValueVersion.findMany({ where: { programId: request.programId }, orderBy: { effectiveAt: "desc" }, take: 100 })]);
    return reply.send({ data: { policy, creditValue, versions, schedule: redemptionSchedule(policy) } });
  });
  app.put("/admin/credit-policy", { preHandler: [requireCapability("point_type.manage")] }, async (request, reply) => {
    const body = policySchema.parse(request.body);
    const policy = await prisma.$transaction(async (tx) => {
      await lockLedger(tx, request.programId);
      const before = await programBook(tx, request.programId);
      const result = await tx.creditProgramPolicy.upsert({ where: { programId: request.programId }, create: { programId: request.programId, ...body }, update: body });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "program_book", request.programId, { before, after: result }, undefined, tx);
      return result;
    });
    // A durable in-app announcement is visible to all members through /credit-policy.
    return reply.send({ data: policy });
  });
  app.post("/admin/credit-values", { preHandler: [requireCapability("point_type.manage")] }, async (request, reply) => {
    const body = z.object({ valueMinor: z.number().int().positive().max(2147483647), currency: z.string().trim().transform((value) => value.toUpperCase()).pipe(z.string().regex(/^[A-Z]{3}$/)), effectiveAt: z.string().datetime(), reason: z.string().trim().min(5).max(500).refine((value) => /\p{L}/u.test(value) && !/^(.)\1+$/u.test(value), "Enter a meaningful reason containing words") }).parse(request.body);
    const version = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`credit-value:${request.programId}`}))::text`;
      const effectiveAt = new Date(body.effectiveAt);
      const duplicate = await tx.creditValueVersion.findFirst({ where: { programId: request.programId, effectiveAt } });
      if (duplicate) throw new LoyaltyError("CREDIT_VALUE_EFFECTIVE_DATE_EXISTS", 409);
      const created = await tx.creditValueVersion.create({ data: { ...body, effectiveAt, programId: request.programId, createdById: request.actor.id } });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "credit_value_version", created.id, { ...body, reviewRewardPrices: true }, body.reason, tx);
      return created;
    });
    return reply.status(201).send({ data: { ...version, reviewRewardPrices: true } });
  });
  done();
}
