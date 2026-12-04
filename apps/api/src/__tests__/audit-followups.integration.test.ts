import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("../lib/member-notifications.js", () => ({ notifyCreditAdjustment: vi.fn().mockResolvedValue(undefined), notifyCreditExchangeDecision: vi.fn() }));
import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { creditsRoutes } from "../routes/credits.js";
import { adminRewardsRoutes } from "../routes/admin/rewards.js";
import { LoyaltyError } from "../lib/errors.js";
import { stopBankCycleExpiryScheduler } from "../lib/bank-cycle-scheduler.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("December audit follow-ups", () => {
  afterAll(async () => { await prisma.$disconnect(); });
  afterEach(() => stopBankCycleExpiryScheduler());
  async function fixture() {
    const program = await prisma.program.create({ data: { name: `Audit fixes ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find(t => t.code === "P")!, r = pointTypes.find(t => t.code === "R")!;
    const admin = await prisma.adminUser.create({ data: { programId: program.id, email: `${randomUUID()}@example.test`, name: "Owner", passwordHash: "test", role: "OWNER" } });
    const actor = { type: "ADMIN_USER", id: admin.id };
    const member = await prisma.member.create({ data: { programId: program.id, department: "Engineering" } });
    const recipient = await prisma.member.create({ data: { programId: program.id, department: "Finance" } });
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-1000), endsAt: new Date(Date.now()+86400000) } });
    await walletService.issueBank(program.id, { pointTypeId: p.id }, 1000, "Fund audit test", actor, randomUUID());
    const app = Fastify();
    app.setErrorHandler((err, _req, reply) => reply.status(err instanceof LoyaltyError ? err.httpStatus : err instanceof ZodError ? 400 : 500).send({ error: { code: err instanceof LoyaltyError ? err.code : "VALIDATION_ERROR", message: err.message } }));
    app.addHook("preHandler", async req => { req.programId = program.id; req.actor = actor; req.apiKeyScope = "SERVER"; req.adminId = admin.id; req.memberId = member.id; });
    await app.register(creditsRoutes); await app.register(adminRewardsRoutes);
    return { app, program, member, recipient, admin, actor, p, r };
  }
  it("combines department, category, magnitude and direction without leaking other departments", async () => {
    const f = await fixture(); try {
      await walletService.adjust(f.program.id, f.member.id, { pointTypeId: f.r.id }, 30, "Give test balance", f.actor, randomUUID());
      const category = await prisma.creditCategory.create({ data: { programId: f.program.id, name: "Teamwork" } });
      await walletService.give(f.member.id, f.program.id, { sourcePointTypeId: f.r.id, destinationPointTypeId: f.r.id, recipients: [{ memberId: f.recipient.id, amount: 7 }], categoryId: category.id, message: "Thanks for your help", idempotencyKey: randomUUID() });
      const find = (query: string) => f.app.inject({ method: "GET", url: `/admin/credits/transactions?${query}` });
      const outgoing = await find(`department=engineering&minAmount=7&maxAmount=7&direction=decrease&categoryId=${category.id}`);
      expect(outgoing.statusCode, outgoing.body).toBe(200); expect(outgoing.json().data.total).toBe(1);
      expect(outgoing.json().data.items[0]).toMatchObject({ memberId: f.member.id, amount: -7 });
      const incoming = await find("department=Finance&minAmount=7&maxAmount=7&direction=increase");
      expect(incoming.json().data.total).toBe(1); expect(incoming.json().data.items[0].memberId).toBe(f.recipient.id);
      expect((await find(`department=Finance&member=${f.member.id}`)).json().data.total).toBe(0);
      expect((await find("department=Missing&minAmount=1")).json().data.total).toBe(0);
      expect((await find("minAmount=8&maxAmount=7")).statusCode).toBe(400);
      expect((await find("minAmount=1.5")).statusCode).toBe(400);
    } finally { await f.app.close(); }
  }, 30000);
  it("filters global and per-reward redemption history by date, reward and status, scoped to company", async () => {
    const f = await fixture(); try {
      const reward = await prisma.reward.create({ data: { programId: f.program.id, name: "Coffee voucher", pointsCost: 10, creditPrice: 10 } });
      const other = await prisma.program.create({ data: { name: "Other company" } });
      const foreign = await prisma.reward.create({ data: { programId: other.id, name: "Coffee voucher", pointsCost: 10 } });
      for (const [rewardId, date, status] of [[reward.id,"2026-12-01T01:02:03Z","PENDING"],[reward.id,"2026-12-02T01:02:03Z","FULFILLED"],[foreign.id,"2026-12-01T01:02:03Z","PENDING"]] as const) {
        await prisma.rewardRedemption.create({ data: { rewardId, memberId: f.member.id, pointsSpent: 10, redeemedAt: new Date(date), fulfillmentStatus: status } });
      }
      const range = "reward=coffee&from=2026-12-01T00%3A00%3A00Z&to=2026-12-01T23%3A59%3A59Z&status=PENDING&pageSize=1";
      const global = await f.app.inject({ method: "GET", url: `/admin/rewards/redemptions?${range}` });
      expect(global.statusCode, global.body).toBe(200); expect(global.json().data.total).toBe(1);
      expect(global.json().data.items[0].reward.id).toBe(reward.id);
      const single = await f.app.inject({ method: "GET", url: `/admin/rewards/${reward.id}/redemptions?${range}` });
      expect(single.json().data.total).toBe(1);
      const forbidden = await f.app.inject({ method: "GET", url: `/admin/rewards/${foreign.id}/redemptions` });
      expect(forbidden.json().data.total).toBe(0);
      const invalid = await f.app.inject({ method: "GET", url: "/admin/rewards/redemptions?from=2026-12-03T00%3A00%3A00Z&to=2026-12-01T00%3A00%3A00Z" });
      expect(invalid.statusCode).toBe(400);
    } finally { await f.app.close(); }
  }, 30000);
  it("recovers a committed Give after its category was deactivated without transferring again", async () => {
    const f = await fixture(); try {
      await walletService.adjust(f.program.id, f.member.id, { pointTypeId: f.r.id }, 20, "Give recovery balance", f.actor, randomUUID());
      const category = await prisma.creditCategory.create({ data: { programId: f.program.id, name: "Recognition" } });
      const key = randomUUID();
      const payload = { sourcePointTypeId: f.r.id, destinationPointTypeId: f.r.id, recipients: [{ memberId: f.recipient.id, amount: 5 }], message: "Thank you for helping", categoryId: category.id };
      const send = () => f.app.inject({ method: "POST", url: "/credits/give", headers: { "idempotency-key": key }, payload });
      const first = await send(); expect(first.statusCode, first.body).toBe(201);
      await prisma.creditCategory.update({ where: { id: category.id }, data: { isActive: false } });
      const recovered = await send(); expect(recovered.statusCode, recovered.body).toBe(200);
      expect(recovered.json().data.idempotent).toBe(true);
      expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: f.member.id, pointTypeId: f.r.id } } })).balance).toBe(15);
      expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: f.recipient.id, pointTypeId: f.r.id } } })).balance).toBe(5);
      expect((await f.app.inject({ method: "POST", url: "/credits/give", headers: { "idempotency-key": randomUUID() }, payload })).statusCode).toBe(404);
    } finally { await f.app.close(); }
  }, 30000);
  it("writes a single completion audit for successful selected-group Seed despite concurrent replay", async () => {
    const f = await fixture(); try {
      const key = randomUUID();
      const send = () => f.app.inject({ method: "POST", url: "/admin/credits/adjust/bulk", headers: { "idempotency-key": key }, payload: { memberIds: [f.member.id,f.recipient.id], pointTypeId: f.p.id, amount: 3, reason: "Team Seed audit" } });
      for (const response of await Promise.all([send(),send()])) expect(response.statusCode, response.body).toBe(201);
      const replay = await send(); expect(replay.json().data.successRows).toBe(2);
      const audit = await prisma.auditLog.findMany({ where: { programId: f.program.id, entityId: replay.json().data.id, action: "CREDIT_BULK", diff: { path: ["operation"], equals: "BULK_ADJUSTMENT_COMPLETED" } } });
      expect(audit).toHaveLength(1); expect(audit[0]!.diff).toMatchObject({ totalRows: 2, successRows: 2, failedRows: 0, totalAmount: 6 });
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally { await f.app.close(); }
  }, 30000);
});
