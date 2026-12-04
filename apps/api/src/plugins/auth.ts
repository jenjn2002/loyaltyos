import type { AuditActorType } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";

import { prisma } from "../db.js";
import type { AuditActor } from "../lib/audit.js";
import { hashApiKeySecret } from "../lib/api-keys.js";
import { adminLucia } from "../lib/auth/admin-lucia.js";
import { lucia } from "../lib/auth/lucia.js";
import { LoyaltyError } from "../lib/errors.js";
import { assertAnyCapability, assertCapability, capabilityForAdminRequest } from "../lib/permissions.js";

declare module "fastify" {
  interface FastifyRequest {
    programId: string;
    apiKeyScope: string;
    memberId: string | null;
    adminId: string | null;
    actor: AuditActor;
  }
}

// eslint-disable-next-line @typescript-eslint/require-await
async function authPluginImpl(app: FastifyInstance): Promise<void> {
  app.decorateRequest("programId", "");
  app.decorateRequest("apiKeyScope", "");
  app.decorateRequest("memberId", null);
  app.decorateRequest("adminId", null);
  app.decorateRequest("actor", { type: "SYSTEM" as AuditActorType, id: "anonymous" });

  app.addHook("preHandler", async (request) => {
    // Replace shared default actor with a fresh per-request instance
    request.actor = { type: "SYSTEM" as AuditActorType, id: "anonymous" };

    // Skip auth for public routes (magic link, admin login, etc.)
    if (
      request.url.startsWith("/api/v1/auth/") ||
      (request.method === "GET" && request.url.startsWith("/api/v1/public/documentation")) ||
      request.url.startsWith("/api/v1/admin/auth/microsoft") ||
      request.url.startsWith("/api/v1/admin/login") ||
      request.url.startsWith("/api/v1/admin/logout") ||
      request.url.startsWith("/healthz") ||
      request.url.startsWith("/readyz")
    ) {
      return;
    }

    // 1. An explicit member bearer token takes precedence over cookies. The
    // admin and customer apps can run on different ports of the same host,
    // which means the browser sends both cookies to both apps. Checking the
    // admin cookie first would incorrectly turn a customer request into an
    // admin request and leave request.memberId empty.
    const authorization = request.headers.authorization;
    if (authorization?.startsWith("Bearer ")) {
      const sessionId = authorization.slice("Bearer ".length).trim();
      if (sessionId) {
        const { user } = await lucia.validateSession(sessionId);
        if (user) {
          if (user.status !== "ACTIVE") {
            throw new LoyaltyError("MEMBER_INACTIVE", 403);
          }
          request.memberId = user.id;
          request.programId = user.programId;
          request.apiKeyScope = "MEMBER";
          request.actor = { type: "MEMBER", id: user.id };
          return;
        }
      }
    }

    // 2. Try admin session (cookie)
    const cookieHeader = request.headers.cookie;
    if (cookieHeader) {
      const adminSessionId = adminLucia.readSessionCookie(cookieHeader);
      if (adminSessionId) {
        const { user: adminUser } = await adminLucia.validateSession(adminSessionId);
        if (adminUser) {
          request.adminId = adminUser.id;
          request.programId = adminUser.programId;
          request.apiKeyScope = "SERVER";
          request.actor = { type: "ADMIN_USER", id: adminUser.id };
          return;
        }
      }
    }

    // 3. Try member session cookie
    if (cookieHeader) {
      const sessionId = lucia.readSessionCookie(cookieHeader);
      if (sessionId) {
        const { session: _session, user } = await lucia.validateSession(sessionId);
        if (user) {
          // Treat an omitted status as legacy ACTIVE; migrated records always
          // have an explicit status with ACTIVE as the database default.
          if (user.status !== "ACTIVE") {
            throw new LoyaltyError("MEMBER_INACTIVE", 403);
          }
          request.memberId = user.id;
          request.programId = user.programId;
          request.apiKeyScope = "MEMBER";
          request.actor = { type: "MEMBER", id: user.id };
          return;
        }
      }
    }

    // 4. Fall back to API key
    const apiKey = request.headers["x-api-key"] as string | undefined;
    const programId = request.headers["x-program-id"] as string | undefined;

    if (!apiKey) {
      throw Object.assign(new Error("Missing X-API-Key header or valid session"), {
        statusCode: 401,
      });
    }

    // The demo seed key is public by design and must never authenticate a
    // production request, even if an old database still contains that row.
    if (apiKey.startsWith("sha256:") || (process.env.NODE_ENV === "production" && apiKey === "dev-key")) {
      throw Object.assign(new Error("Invalid API key"), { statusCode: 401 });
    }

    // New credentials are stored as digests. Keep existing legacy keys working
    // until explicitly rotated, but never accept a database digest as a secret.
    const hashedKey = await prisma.apiKey.findUnique({
      where: { key: hashApiKeySecret(apiKey) },
    });
    const key = hashedKey ?? await prisma.apiKey.findUnique({ where: { key: apiKey } });

    if (!key?.isActive) {
      throw Object.assign(new Error("Invalid API key"), { statusCode: 401 });
    }

    if (key.expiresAt && key.expiresAt < new Date()) {
      throw Object.assign(new Error("API key has expired"), { statusCode: 401 });
    }

    if (programId && programId !== key.programId) {
      throw Object.assign(new Error("API key cannot access the requested program"), {
        statusCode: 403,
      });
    }

    await prisma.apiKey.update({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });

    request.programId = key.programId;
    request.apiKeyScope = key.scope;
    request.actor = { type: "API_KEY", id: key.id };
  });

  // All protected admin routes require an admin session or a server-scoped key.
  // This guard is global so a newly added admin module cannot accidentally omit it.
  app.addHook("preHandler", async (request) => {
    if (!request.url.startsWith("/api/v1/admin/")) return;
    if (
      request.url.startsWith("/api/v1/admin/login") ||
      request.url.startsWith("/api/v1/admin/logout") ||
      request.url.startsWith("/api/v1/admin/auth/microsoft")
    )
      return;
    if (!request.adminId && request.apiKeyScope !== "SERVER")
      throw Object.assign(new Error("Admin access required"), { statusCode: 403 });
    const capability = capabilityForAdminRequest(request.method, request.url);
    const profilePath = request.url.split("?")[0] ?? "";
    const isDatasetExport = request.url.startsWith("/api/v1/admin/exports");
    const isMemberFieldDefinitionsRequest =
      profilePath === "/api/v1/admin/member-fields" &&
      (request.method === "GET" || request.method === "HEAD");
    const isSelfProfileRequest =
      profilePath === "/api/v1/admin/me" &&
      (request.method === "GET" || request.method === "PATCH");
    // These modules combine a module capability with configured document/field
    // roles or private attachment-context access. Each registered handler checks
    // its own policy and requires an actual admin session (not a server API key).
    const isContextGuardedCustomModule =
      profilePath.startsWith("/api/v1/admin/customization/") ||
      profilePath === "/api/v1/admin/attachments" ||
      profilePath.startsWith("/api/v1/admin/attachments/");
    if (!capability && !isSelfProfileRequest && !isDatasetExport && !isMemberFieldDefinitionsRequest && !isContextGuardedCustomModule)
      throw Object.assign(new Error("Admin permission denied"), { statusCode: 403 });
    if (
      profilePath === "/api/v1/admin/settings/api-keys" &&
      (request.method === "GET" || request.method === "HEAD")
    ) await assertAnyCapability(request, ["api_key.view", "api_key.manage"]);
    else if (profilePath === "/api/v1/admin/event-definitions" && (request.method === "GET" || request.method === "HEAD"))
      await assertAnyCapability(request, ["event.view", "event.manage"]);
    else if (capability) await assertCapability(request, capability);
  });
}

export const authPlugin = fp(authPluginImpl, { name: "auth" });
export default authPlugin;
