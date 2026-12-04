import Fastify from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: vi.fn() } }));
vi.mock("../lib/member-notifications.js", () => ({ notifyCreditAdjustment: vi.fn() }));
vi.mock("../lib/occasion-issuance.js", () => ({ issueOnboardingForMember: vi.fn() }));

import { prisma } from "../db.js";
import { errorHandler } from "../lib/error-handler.js";
import { authRoutes } from "../routes/auth.js";
import { membersRoutes } from "../routes/members.js";
import { adminCreditUsersRoutes } from "../routes/admin/credit-users.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("magic-link consumption and credential revocation", () => {
  afterAll(async () => { await prisma.$disconnect(); });
  async function fixture(withCredential = true) {
    const program = await prisma.program.create({ data: { name: `Magic link ${randomUUID()}` } });
    const member = await prisma.member.create({ data: { programId: program.id, email: `${randomUUID()}@example.test` } });
    if (withCredential) await prisma.memberCredential.create({ data: { programId: program.id, memberId: member.id, username: member.email!, usernameNormalized: member.email!, passwordHash: "fixture" } });
    const admin = await prisma.adminUser.create({ data: { programId: program.id, email: `${randomUUID()}@example.test`, name: "Owner", role: "OWNER", passwordHash: "fixture" } });
    const raw = randomUUID();
    const token = await prisma.magicLinkToken.create({ data: { memberId: member.id, tokenHash: createHash("sha256").update(raw).digest("hex"), expiresAt: new Date(Date.now() + 900_000) } });
    const app = Fastify(); app.setErrorHandler(errorHandler);
    app.addHook("preHandler", async (req) => { req.programId = program.id; req.adminId = admin.id; req.apiKeyScope = "SERVER"; req.actor = { type: "ADMIN_USER", id: admin.id }; });
    await app.register(authRoutes); await app.register(membersRoutes); await app.register(adminCreditUsersRoutes);
    const verify = () => app.inject({ method: "POST", url: "/auth/verify-magic-link", payload: { token: raw } });
    const sessions = () => prisma.session.count({ where: { userId: member.id } });
    return { app, member, token, verify, sessions };
  }
  it("allows exactly one concurrent token claim and persists a valid Lucia session", async () => {
    const f = await fixture(); try {
      const responses = await Promise.all([f.verify(), f.verify()]);
      expect(responses.map(r => r.statusCode).sort()).toEqual([200, 401]);
      expect(await f.sessions()).toBe(1);
      const success = responses.find(r => r.statusCode === 200)!;
      const session = await prisma.session.findUniqueOrThrow({ where: { id: success.json().data.sessionId } });
      expect(session.userId).toBe(f.member.id);
      expect(success.headers["set-cookie"]).toContain("loyaltyos_session");
      expect((await f.verify()).statusCode).toBe(401);
    } finally { await f.app.close(); }
  });
  it.each([true, false])("revokes old-email links and sessions with credential=%s", async withCredential => {
    const f = await fixture(withCredential); try {
      await prisma.session.create({ data: { id: randomUUID(), userId: f.member.id, expiresAt: new Date(Date.now()+86_400_000) } });
      const changed = await f.app.inject({ method: "PATCH", url: `/members/${f.member.id}`, payload: { email: `${randomUUID()}@example.test` } });
      expect(changed.statusCode, changed.body).toBe(200);
      expect(await f.sessions()).toBe(0);
      expect((await f.verify()).statusCode).toBe(401);
      expect(await f.sessions()).toBe(0);
    } finally { await f.app.close(); }
  });
  it("revokes links on email changes through member import", async () => {
    const f = await fixture(false); try {
      const imported = await f.app.inject({ method: "POST", url: "/admin/members/bulk", payload: { rows: [{ memberId: f.member.id, email: `${randomUUID()}@example.test` }] } });
      expect(imported.statusCode, imported.body).toBe(201);
      expect(imported.json().data.successRows).toBe(1);
      expect((await f.verify()).statusCode).toBe(401);
    } finally { await f.app.close(); }
  });
  it.each(["PUT", "DELETE"] as const)("revokes outstanding links when credentials change through %s", async method => {
    const f = await fixture(); try {
      const changed = await f.app.inject({ method, url: `/admin/members/${f.member.id}/credentials`, ...(method === "PUT" ? { payload: { password: "New-test-password123" } } : {}) });
      expect(changed.statusCode, changed.body).toBe(method === "PUT" ? 200 : 204);
      expect((await f.verify()).statusCode).toBe(401);
      expect(await f.sessions()).toBe(0);
    } finally { await f.app.close(); }
  });
});
