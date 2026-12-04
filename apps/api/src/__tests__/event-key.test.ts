import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ eventDefinition: { create: vi.fn() } }));
vi.mock("../db.js", () => ({ prisma: db }));
vi.mock("../lib/audit.js", () => ({ audit: vi.fn() }));
vi.mock("../lib/created-by.js", () => ({ createdByForEntities: vi.fn() }));
vi.mock("../lib/permissions.js", () => ({ requireCapability: () => async () => {} }));

import { adminEventDefinitionsRoutes } from "../routes/admin/event-definitions.js";

describe("generated event keys", () => {
  let app: FastifyInstance;
  beforeEach(async () => {
    vi.clearAllMocks();
    db.eventDefinition.create.mockImplementation(async ({ data }) => ({ id: "event-1", ...data }));
    app = Fastify();
    app.addHook("preHandler", async (request) => {
      request.programId = "program-1";
      request.actor = { type: "ADMIN_USER", id: "admin-1" };
    });
    await app.register(adminEventDefinitionsRoutes);
  });
  afterEach(async () => { await app.close(); });

  it.each([undefined, "", "user-provided-key"])("generates its own key when a client sends %s", async (key) => {
    const response = await app.inject({ method: "POST", url: "/admin/event-definitions", payload: { key, name: "Welcome event", automation: { mode: "ONBOARDING" } } });
    expect(response.statusCode).toBe(201);
    expect(response.json().data.key).toMatch(/^event\.[a-f0-9-]{36}$/);
    expect(db.eventDefinition.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ programId: "program-1", requiresApproval: false }) }));
  });
});
