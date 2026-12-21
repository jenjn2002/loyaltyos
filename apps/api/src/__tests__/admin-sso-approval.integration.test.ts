import Fastify from "fastify";
import { hashPassword, verifyPassword } from "@loyaltyos/core";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MicrosoftIdentityClaims } from "../lib/microsoft-auth.js";
const sso = vi.hoisted(() => ({ state: null as NonNullable<ReturnType<typeof import("../lib/microsoft-auth.js").readMicrosoftState>> | null, identity: null as MicrosoftIdentityClaims | null }));
vi.mock("../lib/microsoft-auth.js", async () => ({
  ...await vi.importActual<typeof import("../lib/microsoft-auth.js")>("../lib/microsoft-auth.js"),
  readMicrosoftState: () => sso.state,
  validateMicrosoftConfig: vi.fn(),
  discoverMicrosoft: vi.fn(async () => ({})),
  exchangeMicrosoftCode: vi.fn(async () => sso.identity),
}));
import { prisma } from "../db.js";
import { adminLucia } from "../lib/auth/admin-lucia.js";
import { errorHandler } from "../lib/error-handler.js";
import { adminMicrosoftRedirectUri } from "../lib/public-urls.js";
import { authPlugin } from "../plugins/auth.js";
import { adminAuthRoutes } from "../routes/admin/auth.js";
const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("verified Admin SSO approval", () => {
  const app = Fastify();
  let programId: string, owner: { cookie: string }, superAdmin: { cookie: string };
  async function account(role: string, extra: { isActive?: boolean; ssoPendingApproval?: boolean; lastLoginAt?: Date } = {}) {
    return prisma.adminUser.create({ data: { programId, role, name: role, email: `${randomUUID()}@example.test`, passwordHash: "fixture", ...extra } });
  }
  async function headers(id: string) { const s = await adminLucia.createSession(id, {}); return { cookie: adminLucia.createSessionCookie(s.id).serialize() }; }
  const callback = () => app.inject({ method: "GET", url: "/api/v1/admin/auth/microsoft/callback?code=verified-code&state=nonce" });
  const approve = (id: string, actor: { cookie: string }, role: string) => app.inject({ method: "PATCH", url: `/api/v1/admin/users/${id}`, headers: actor, payload: { role, isActive: true, approveSso: true } });
  beforeAll(async () => { app.setErrorHandler(errorHandler); await app.register(authPlugin); await app.register(adminAuthRoutes, { prefix: "/api/v1" }); await app.ready(); });
  beforeEach(async () => {
    programId = (await prisma.program.create({ data: { name: "SSO approval test" } })).id;
    owner = await headers((await account("OWNER")).id); superAdmin = await headers((await account("SUPER_ADMIN")).id);
    await prisma.adminRoleDefinition.create({ data: { programId, role: "CUSTOM_STAFF", label: "Staff" } });
    const clientId = randomUUID();
    await prisma.microsoftAuthConfig.create({ data: { programId, enabled: true, clientId, tenantId: randomUUID(), encryptedClientSecret: "fixture" } });
    sso.state = { programId, clientId, redirectUri: adminMicrosoftRedirectUri(), state: "nonce", nonce: "fixture", codeVerifier: "fixture", expiresAt: Date.now() + 60000 };
    sso.identity = { email: `${randomUUID()}@example.test`, displayName: "Pending colleague", subject: randomUUID(), tenantId: randomUUID(), givenName: "Pending", familyName: "Colleague" };
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });
  it("shows a first-time SSO request to Owner and permits SSO only after explicit approval", async () => {
    const pending = await callback();
    expect(pending.statusCode).toBe(302);
    expect(new URL(pending.headers.location!).searchParams.get("error")).toBe("ADMIN_MICROSOFT_ACCOUNT_PENDING");
    const user = await prisma.adminUser.findUniqueOrThrow({ where: { email: sso.identity!.email! } });
    expect(user).toMatchObject({ role: "OPERATOR", isActive: false, ssoPendingApproval: true, lastLoginAt: null, locale: "en-US" });
    expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(0);
    const list = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: owner });
    expect(list.json().data).toContainEqual(expect.objectContaining({ id: user.id, ssoPendingApproval: true }));
    const approved = await approve(user.id, owner, "CUSTOM_STAFF");
    expect(approved.statusCode, approved.body).toBe(200);
    expect(approved.json().data).toMatchObject({ role: "CUSTOM_STAFF", isActive: true, ssoPendingApproval: false });
    const signedIn = await callback();
    expect(signedIn.statusCode).toBe(302);
    expect(new URL(signedIn.headers.location!).searchParams.has("error")).toBe(false);
    expect(signedIn.cookies.some(c => c.name === "loyaltyos_admin_session" && Boolean(c.value))).toBe(true);
    expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(1);
  }, 30000);
  it("requires a custom role when approving SSO", async () => {
    const user = await account("OPERATOR", { isActive: false, ssoPendingApproval: true });
    expect((await approve(user.id, superAdmin, "SUPER_ADMIN")).statusCode).toBe(400);
    const allowed = await approve(user.id, superAdmin, "CUSTOM_STAFF");
    expect(allowed.statusCode, allowed.body).toBe(200);
    expect(allowed.json().data).toMatchObject({ role: "CUSTOM_STAFF", isActive: true, ssoPendingApproval: false });
  });
  it("shows inactive accounts without treating them as pending SSO", async () => {
    const inactive = await account("OPERATOR", { isActive: false });
    const list = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: owner });
    expect(list.json().data).toContainEqual(expect.objectContaining({ id: inactive.id, isActive: false, ssoPendingApproval: false }));
    expect((await approve(inactive.id, owner, "SUPER_ADMIN")).statusCode).toBe(409);
    sso.identity!.email = inactive.email;
    expect(new URL((await callback()).headers.location!).searchParams.get("error")).toBe("ADMIN_ACCOUNT_INACTIVE");
  });
  it("lets Owner manage every non-Owner company role while preserving Super Admin boundaries", async () => {
    const active = await account("OPERATOR");
    const auditor = await account("ANALYST");
    await prisma.adminRoleDefinition.create({ data: { programId, role: "CUSTOM_REVIEW", label: "Review" } });
    const custom = await account("CUSTOM_REVIEW");
    const foreignProgram = await prisma.program.create({ data: { name: "Foreign company" } });
    const foreign = await prisma.adminUser.create({ data: { programId: foreignProgram.id, role: "OPERATOR", name: "Foreign", email: `${randomUUID()}@example.test`, passwordHash: "fixture" } });
    const list = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: owner });
    expect(list.statusCode).toBe(200);
    for (const user of [active, auditor, custom]) expect(list.json().data).toContainEqual(expect.objectContaining({ id: user.id, role: user.role }));
    expect(list.json().data.some((user: { id: string }) => user.id === foreign.id)).toBe(false);
    expect(list.json().data.some((user: object) => "passwordHash" in user)).toBe(false);
    for (const user of [active, auditor, custom]) {
      await headers(user.id);
      const result = await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${user.id}`, headers: owner, payload: { isActive: false } });
      expect(result.statusCode).toBe(200);
      expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(0);
    }
    const protectedOwner = await account("OWNER");
    expect((await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${protectedOwner.id}`, headers: owner, payload: { isActive: false } })).statusCode).toBe(409);
    expect((await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${foreign.id}`, headers: owner, payload: { isActive: false } })).statusCode).toBe(404);
    const operationalList = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: superAdmin });
    expect(operationalList.json().data.some((user: { role: string }) => user.role === "SUPER_ADMIN")).toBe(true);
    expect((await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${active.id}`, headers: superAdmin, payload: { isActive: false } })).statusCode).toBe(200);
  });
  it("updates names without changing credentials and revokes sessions when resetting a password", async () => {
    const user = await account("OPERATOR");
    const oldHash = await hashPassword("Initial-Password123!");
    await prisma.adminUser.update({ where: { id: user.id }, data: { passwordHash: oldHash } });
    await headers(user.id);
    const rename = await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${user.id}`, headers: owner, payload: { name: " Updated name " } });
    expect(rename.statusCode).toBe(200);
    expect(rename.json().data.name).toBe("Updated name");
    expect((await prisma.adminUser.findUnique({ where: { id: user.id } }))?.passwordHash).toBe(oldHash);
    expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(1);
    const invalid = await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${user.id}`, headers: superAdmin, payload: { password: "short" } });
    expect(invalid.statusCode).toBe(400);
    expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(1);
    const reset = await app.inject({ method: "PATCH", url: `/api/v1/admin/users/${user.id}`, headers: superAdmin, payload: { password: "Updated-Password123!" } });
    expect(reset.statusCode).toBe(200);
    expect(reset.json().data.passwordHash).toBeUndefined();
    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifyPassword(updated.passwordHash, "Updated-Password123!")).toBe(true);
    expect(await verifyPassword(updated.passwordHash, "Initial-Password123!")).toBe(false);
    expect(await prisma.adminSession.count({ where: { userId: user.id } })).toBe(0);
    const logs = await prisma.auditLog.findMany({ where: { programId, entityId: user.id } });
    expect(logs.some(log => (log.diff as { passwordReset?: boolean }).passwordReset === true)).toBe(true);
    expect(JSON.stringify(logs)).not.toContain("Updated-Password123!");
    expect(JSON.stringify(logs)).not.toContain(updated.passwordHash);
  });
  it.each(["CUSTOM_SUPPORT", "CUSTOM_FINANCE"])("allows Owner to approve SSO as %s", async (role) => {
    if (role.startsWith("CUSTOM_")) await prisma.adminRoleDefinition.create({ data: { programId, role, label: "Support" } });
    const user = await account("OPERATOR", { isActive: false, ssoPendingApproval: true });
    const result = await approve(user.id, owner, role);
    expect(result.statusCode, result.body).toBe(200);
    expect(result.json().data).toMatchObject({ role, isActive: true, ssoPendingApproval: false });
    expect((await approve(user.id, owner, "CUSTOM_STAFF")).statusCode).toBe(409);
    expect((await prisma.adminUser.findUnique({ where: { id: user.id } }))?.role).toBe(role);
  });
  it("cannot overwrite another approver's completed decision", async () => {
    const user = await account("OPERATOR", { isActive: false, ssoPendingApproval: true });
    const responses = await Promise.all([approve(user.id, owner, "CUSTOM_STAFF"), approve(user.id, superAdmin, "CUSTOM_STAFF")]);
    expect(responses.map(r => r.statusCode).sort()).toEqual([200, 409]);
    expect(await prisma.adminUser.findUnique({ where: { id: user.id } })).toMatchObject({ isActive: true, ssoPendingApproval: false });
  });
  it("does not claim a cross-company email collision is a pending request", async () => {
    const foreign = await prisma.program.create({ data: { name: "Other company" } });
    await prisma.adminUser.create({ data: { programId: foreign.id, email: sso.identity!.email!, name: "Other", role: "OPERATOR", passwordHash: "fixture" } });
    const result = await callback();
    expect(new URL(result.headers.location!).searchParams.get("error")).toBe("ADMIN_MICROSOFT_ACCOUNT_UNAVAILABLE");
    expect(await prisma.adminUser.count({ where: { programId, ssoPendingApproval: true } })).toBe(0);
  });
  it("backfills only verified SSO requests that have never been approved or logged in", async () => {
    const pending = await account("OPERATOR", { isActive: false });
    const deactivated = await account("OPERATOR", { isActive: false });
    const manual = await account("OPERATOR", { isActive: false });
    const loggedIn = await account("OPERATOR", { isActive: false, lastLoginAt: new Date() });
    for (const user of [pending, deactivated, loggedIn]) await prisma.auditLog.create({ data: { programId, actorType: "SYSTEM", actorId: "fixture", action: "CONFIG_CHANGE", entityType: "admin_user", entityId: user.id, diff: { source: "microsoft", pendingApproval: true }, createdAt: new Date(Date.now()-10000) } });
    await prisma.auditLog.create({ data: { programId, actorType: "SYSTEM", actorId: "fixture", action: "CONFIG_CHANGE", entityType: "admin_user", entityId: deactivated.id, diff: { isActive: true } } });
    const sql = readFileSync(new URL("../../prisma/migrations/20261221090000_admin_sso_pending_approval/migration.sql", import.meta.url), "utf8");
    await prisma.$executeRawUnsafe(sql.slice(sql.indexOf('UPDATE "AdminUser"'), sql.indexOf('ALTER TABLE "AdminUser" ADD CONSTRAINT')));
    const rows = await prisma.adminUser.findMany({ where: { id: { in: [pending.id,deactivated.id,manual.id,loggedIn.id] } } });
    expect(rows.filter(row => row.ssoPendingApproval).map(row => row.id)).toEqual([pending.id]);
  });
});
