import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../db.js";
import { adminLucia } from "../lib/auth/admin-lucia.js";
import { errorHandler } from "../lib/error-handler.js";
import { ADMIN_CAPABILITIES } from "../lib/permissions.js";
import { authPlugin } from "../plugins/auth.js";
import { adminEventDefinitionsRoutes } from "../routes/admin/event-definitions.js";
import { adminMemberFieldsRoutes } from "../routes/admin/member-fields.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("event-only administrator", () => {
  afterAll(async () => { await prisma.$disconnect(); });
  it("manages and reads its schedules without gaining campaign or member-field access", async () => {
    const program = await prisma.program.create({ data: { name: `Event permissions ${randomUUID()}` } });
    const admin = await prisma.adminUser.create({ data: { programId: program.id, role: "OPERATOR", name: "Scheduler", email: `${randomUUID()}@example.test`, passwordHash: "fixture" } });
    await prisma.adminRolePermission.createMany({ data: ADMIN_CAPABILITIES.map(capability => ({ programId: program.id, role: "OPERATOR", capability, allowed: capability === "event.manage" })) });
    const session = await adminLucia.createSession(admin.id, {});
    const headers = { cookie: adminLucia.createSessionCookie(session.id).serialize() };
    const app = Fastify(); app.setErrorHandler(errorHandler);
    await app.register(authPlugin); await app.register(adminEventDefinitionsRoutes, { prefix: "/api/v1" }); await app.register(adminMemberFieldsRoutes, { prefix: "/api/v1" });
    app.post("/api/v1/admin/campaigns", async () => ({ data: {} }));
    try {
      const created = await app.inject({ method: "POST", url: "/api/v1/admin/event-definitions", headers, payload: { name: "Onboarding", automation: { mode: "ONBOARDING", dateField: "joinedAt" } } });
      expect(created.statusCode, created.body).toBe(201);
      const listed = await app.inject({ method: "GET", url: "/api/v1/admin/event-definitions", headers });
      expect(listed.statusCode, listed.body).toBe(200);
      expect(listed.json().data).toHaveLength(1);
      expect((await app.inject({ method: "POST", url: "/api/v1/admin/campaigns", headers, payload: {} })).statusCode).toBe(403);
      expect((await app.inject({ method: "GET", url: "/api/v1/admin/member-fields", headers })).statusCode).toBe(403);
    } finally { await app.close(); }
  });
});
