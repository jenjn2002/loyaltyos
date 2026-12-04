import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { queueMock } = vi.hoisted(() => {
  const jobs = new Map<string, { state: string }>();
  return {
    queueMock: {
      setState: (id: string, state: string) => { jobs.set(id, { state }); },
      add: vi.fn(async (_name: string, _data: unknown, options: { jobId: string }) => { jobs.set(options.jobId, { state: "waiting" }); }),
      getJob: vi.fn(async (jobId: string) => {
        const job = jobs.get(jobId);
        return job ? { getState: async () => job.state, remove: async () => { jobs.delete(jobId); } } : undefined;
      }),
    },
  };
});

vi.mock("../lib/notifications-setup.js", () => ({ notificationsQueue: queueMock }));

import { prisma } from "../db.js";
import { LoyaltyError } from "../lib/errors.js";
import { adminNotificationBroadcastRoutes } from "../routes/admin/notification-broadcasts.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");

describe.skipIf(!enabled)("admin notification broadcasts", () => {
  const originalOneSignalAppId = process.env.ONESIGNAL_APP_ID;
  const originalOneSignalApiKey = process.env.ONESIGNAL_API_KEY;

  afterAll(async () => {
    await prisma.$disconnect();
    if (originalOneSignalAppId === undefined) delete process.env.ONESIGNAL_APP_ID;
    else process.env.ONESIGNAL_APP_ID = originalOneSignalAppId;
    if (originalOneSignalApiKey === undefined) delete process.env.ONESIGNAL_API_KEY;
    else process.env.ONESIGNAL_API_KEY = originalOneSignalApiKey;
  });

  beforeEach(() => vi.clearAllMocks());

  async function setup(role = "OWNER") {
    const program = await prisma.program.create({ data: { name: `Broadcast ${randomUUID()}` } });
    const admin = await prisma.adminUser.create({ data: { programId: program.id, email: `${randomUUID()}@example.test`, name: "Broadcast Admin", passwordHash: "test", role } });
    const app = Fastify();
    app.setErrorHandler((error, _request, reply) => reply.status(error instanceof LoyaltyError ? error.httpStatus : 500).send({ error: { code: error instanceof LoyaltyError ? error.code : "INTERNAL_ERROR", message: error.message } }));
    app.addHook("preHandler", async (request) => {
      request.programId = program.id;
      request.adminId = admin.id;
      request.actor = { type: "ADMIN_USER", id: admin.id };
      request.apiKeyScope = "";
    });
    await app.register(adminNotificationBroadcastRoutes);
    return { app, program, admin };
  }

  it("snapshots active recipients, serves scoped history, and replays the same key exactly once", async () => {
    const f = await setup();
    try {
      const [engineering, people, inactive] = await Promise.all([
        prisma.member.create({ data: { programId: f.program.id, firstName: "Ari", lastName: "One", department: "Engineering" } }),
        prisma.member.create({ data: { programId: f.program.id, firstName: "Bea", lastName: "Two", department: "People" } }),
        prisma.member.create({ data: { programId: f.program.id, status: "INACTIVE" } }),
      ]);
      const key = randomUUID();
      const payload = { title: "Quarterly update", body: "Read the new policy details.", audience: { type: "ALL" } };
      const first = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      expect(first.statusCode, first.body).toBe(201);
      const broadcastId = first.json().data.broadcast.id as string;
      expect(first.json().data.broadcast.recipientCount).toBe(2);
      await prisma.member.create({ data: { programId: f.program.id, firstName: "Later", department: "Engineering" } });
      const replay = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      expect(replay.statusCode, replay.body).toBe(200);
      expect(replay.json().data.idempotent).toBe(true);
      expect(await prisma.notification.count({ where: { broadcastId } })).toBe(2);
      expect(await prisma.auditLog.count({ where: { programId: f.program.id, entityId: broadcastId, action: "SEND_NOTIFICATION_BROADCAST" } })).toBe(1);
      expect(inactive.id).toBeTruthy();

      const departments = await f.app.inject({ method: "GET", url: "/admin/notification-broadcasts/audience-options" });
      expect(departments.json().data.departments).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: "Engineering", count: 2 }),
        expect.objectContaining({ name: "People", count: 1 }),
      ]));
      const history = await f.app.inject({ method: "GET", url: "/admin/notification-broadcasts?pageSize=10" });
      expect(history.json().data.items[0].id).toBe(broadcastId);
      const recipients = await f.app.inject({ method: "GET", url: `/admin/notification-broadcasts/${broadcastId}/recipients` });
      expect(recipients.json().data.items.map((row: { member: { id: string } }) => row.member.id).sort()).toEqual([engineering.id, people.id].sort());
      expect((await f.app.inject({ method: "GET", url: `/admin/notification-broadcasts/${broadcastId}/recipients?search=People` })).json().data.total).toBe(1);

      const departmentKey = randomUUID();
      const departmentBroadcast = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": departmentKey }, payload: { title: "Engineering note", body: "For Engineering.", audience: { type: "DEPARTMENT", department: "Engineering" } } });
      expect(departmentBroadcast.json().data.broadcast.recipientCount).toBe(2);
      const explicitKey = randomUUID();
      const explicit = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": explicitKey }, payload: { title: "Selected note", body: "For Ari.", audience: { type: "MEMBERS", memberIds: [engineering.id] } } });
      expect(explicit.json().data.broadcast.recipientCount).toBe(1);
      const conflict = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": explicitKey }, payload: { title: "Changed note", body: "For Ari.", audience: { type: "MEMBERS", memberIds: [engineering.id] } } });
      expect(conflict.statusCode).toBe(409);
    } finally { await f.app.close(); }
  }, 30000);

  it("serializes simultaneous create requests and rejects inactive or foreign members", async () => {
    const f = await setup(); try {
      const member = await prisma.member.create({ data: { programId: f.program.id } });
      const key = randomUUID();
      const payload = { title: "One message", body: "One inbox item per person.", audience: { type: "MEMBERS", memberIds: [member.id] } };
      const send = () => f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      const responses = await Promise.all([send(), send()]);
      for (const response of responses) expect([200,201], response.body).toContain(response.statusCode);
      expect(new Set(responses.map(response => response.json().data.broadcast.id)).size).toBe(1);
      expect(await prisma.notification.count({ where: { memberId: member.id } })).toBe(1);
      await prisma.member.update({ where: { id: member.id }, data: { status: "INACTIVE" } });
      expect((await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": randomUUID() }, payload })).statusCode).toBe(422);
      const other = await setup(); try {
        expect((await other.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": randomUUID() }, payload })).statusCode).toBe(422);
        expect((await other.app.inject({ method: "GET", url: `/admin/notification-broadcasts/${responses[0].json().data.broadcast.id}/recipients` })).statusCode).toBe(404);
      } finally { await other.app.close(); }
    } finally { await f.app.close(); }
  }, 30000);
  it("allows Auditor history reads and rejects broadcast creation", async () => {
    const f = await setup("ANALYST");
    try {
      const read = await f.app.inject({ method: "GET", url: "/admin/notification-broadcasts" });
      expect(read.statusCode, read.body).toBe(200);
      const write = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": randomUUID() }, payload: { title: "Notice", body: "Text", audience: { type: "ALL" } } });
      expect(write.statusCode, write.body).toBe(403);
    } finally { await f.app.close(); }
  });

  it("creates a single inbox row per member, skips push opt-outs, and safely retries a pending queue handoff", async () => {
    const f = await setup();
    const oldAppId = process.env.ONESIGNAL_APP_ID;
    const oldApiKey = process.env.ONESIGNAL_API_KEY;
    process.env.ONESIGNAL_APP_ID = "test-app-id";
    process.env.ONESIGNAL_API_KEY = "test-api-key";
    try {
      const optedIn = await prisma.member.create({ data: { programId: f.program.id } });
      const optedOut = await prisma.member.create({ data: { programId: f.program.id } });
      await prisma.memberNotificationPreferences.create({ data: { memberId: optedOut.id, programId: f.program.id, channel: "PUSH", optedIn: false } });
      const key = randomUUID();
      const payload = { title: "Safety notice", body: "Check your profile.", audience: { type: "ALL" }, sendPush: true };
      const first = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      expect(first.statusCode, first.body).toBe(201);
      const broadcastId = first.json().data.broadcast.id as string;
      expect(await prisma.notification.count({ where: { broadcastId, channel: "IN_APP" } })).toBe(2);
      expect(await prisma.notification.findUniqueOrThrow({ where: { broadcastId_memberId_channel: { broadcastId, memberId: optedIn.id, channel: "PUSH" } } })).toMatchObject({ status: "PENDING" });
      expect(await prisma.notification.findUniqueOrThrow({ where: { broadcastId_memberId_channel: { broadcastId, memberId: optedOut.id, channel: "PUSH" } } })).toMatchObject({ status: "SKIPPED_OPT_OUT" });
      expect(queueMock.add).toHaveBeenCalledTimes(1);
      const replay = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      expect(replay.json().data.idempotent).toBe(true);
      expect(queueMock.add).toHaveBeenCalledTimes(1);
      delete process.env.ONESIGNAL_APP_ID;
      delete process.env.ONESIGNAL_API_KEY;
      const unconfiguredReplay = await f.app.inject({ method: "POST", url: "/admin/notification-broadcasts", headers: { "idempotency-key": key }, payload });
      expect(unconfiguredReplay.statusCode, unconfiguredReplay.body).toBe(200);
      expect(unconfiguredReplay.json().data.idempotent).toBe(true);
      process.env.ONESIGNAL_APP_ID = "test-app-id";
      process.env.ONESIGNAL_API_KEY = "test-api-key";

      const failedPush = await prisma.notification.update({ where: { broadcastId_memberId_channel: { broadcastId, memberId: optedIn.id, channel: "PUSH" } }, data: { status: "FAILED", error: "test failure" } });
      // The worker has completed the failed delivery; it is no longer waiting.
      queueMock.setState(`notification-broadcast-${failedPush.id}`, "completed");
      const retry = await f.app.inject({ method: "POST", url: `/admin/notification-broadcasts/${broadcastId}/retry-push` });
      expect(retry.statusCode, retry.body).toBe(200);
      expect(retry.json().data.retried).toBe(1);
      expect(queueMock.add).toHaveBeenCalledTimes(2);
    } finally {
      if (oldAppId === undefined) delete process.env.ONESIGNAL_APP_ID; else process.env.ONESIGNAL_APP_ID = oldAppId;
      if (oldApiKey === undefined) delete process.env.ONESIGNAL_API_KEY; else process.env.ONESIGNAL_API_KEY = oldApiKey;
      await f.app.close();
    }
  }, 30000);
});
