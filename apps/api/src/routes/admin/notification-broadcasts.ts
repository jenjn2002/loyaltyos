import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { LoyaltyError } from "../../lib/errors.js";
import { requireCapability } from "../../lib/permissions.js";
import { notificationsQueue } from "../../lib/notifications-setup.js";
import { auditMemberNotificationDeliveryFailure } from "../../lib/notification-delivery-audit.js";

const audienceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ALL") }),
  z.object({ type: z.literal("DEPARTMENT"), department: z.string().trim().min(1).max(120) }),
  z.object({ type: z.literal("MEMBERS"), memberIds: z.array(z.string().trim().min(1)).min(1).max(5000) }),
]);

const createSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(4000),
  audience: audienceSchema,
  sendPush: z.boolean().default(false),
});

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const pushConfigured = (): boolean => Boolean(process.env.ONESIGNAL_APP_ID && process.env.ONESIGNAL_API_KEY);

function normalizedAudience(audience: z.infer<typeof audienceSchema>) {
  if (audience.type === "MEMBERS") {
    if (new Set(audience.memberIds).size !== audience.memberIds.length) {
      throw new LoyaltyError("NOTIFICATION_BROADCAST_DUPLICATE_MEMBER", 400);
    }
    return { type: "MEMBERS" as const, memberIds: [...audience.memberIds].sort() };
  }
  return audience;
}

function requestHash(input: { title: string; body: string; audience: ReturnType<typeof normalizedAudience>; sendPush: boolean }) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}

async function enqueuePushNotifications(ids: string[]): Promise<void> {
  // Broadcast jobs have stable IDs. A create replay can safely recover rows
  // left PENDING after a process crash between the database commit and enqueue,
  // without creating a second delivery job while the original is queued.
  for (let offset = 0; offset < ids.length; offset += 100) {
    await Promise.allSettled(ids.slice(offset, offset + 100).map(async (id) => {
      try {
        const current = await prisma.notification.findUnique({ where: { id }, select: { status: true } });
        if (current?.status !== "PENDING") return;
        const jobId = `notification-broadcast-${id}`;
        const previousJob = await notificationsQueue.getJob(jobId);
        if (previousJob) {
          const state = await previousJob.getState();
          if (state === "failed" || state === "completed") {
            // A worker may have completed since the pending-row snapshot.
            const latest = await prisma.notification.findUnique({ where: { id }, select: { status: true } });
            if (latest?.status !== "PENDING") return;
            await previousJob.remove();
          }
          else return;
        }
        await notificationsQueue.add("send", { notificationId: id }, { jobId });
      } catch (error) {
        const message = `NOTIFICATION_ENQUEUE_FAILED: ${error instanceof Error ? error.message : String(error)}`;
        await prisma.notification.updateMany({ where: { id, channel: "PUSH", status: "PENDING" }, data: { status: "FAILED", error: message } });
        try {
          await auditMemberNotificationDeliveryFailure(id, { failureStage: "ENQUEUE", attemptNumber: 0, error });
        } catch (auditError) {
          console.error("[Notification broadcasts] Could not audit push enqueue failure", { notificationId: id, error: auditError });
        }
        console.warn("[Notification broadcasts] Push enqueue failed", {
          notificationId: id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }));
  }
}

type BroadcastSummary = {
  id: string;
  title: string;
  body: string;
  audience: Prisma.JsonValue;
  recipientCount: number;
  pushRequested: boolean;
  createdAt: Date;
  createdById: string | null;
};

async function findBroadcast(db: PrismaClient, programId: string, id: string) {
  return db.notificationBroadcast.findFirst({
    where: { id, programId },
    include: { createdBy: { select: { id: true, name: true, email: true } } },
  });
}

export function adminNotificationBroadcastRoutes(app: FastifyInstance, _opts: unknown, done: () => void): void {
  app.get("/admin/notification-broadcasts/audience-options", {
    preHandler: [requireCapability("notification.view")],
  }, async (request, reply) => {
    const memberWhere = { programId: request.programId, status: "ACTIVE" as const, deletedAt: null };
    const [activeMemberCount, rows] = await Promise.all([
      prisma.member.count({ where: memberWhere }),
      prisma.member.groupBy({
        by: ["department"],
        where: { ...memberWhere, department: { not: null } },
        _count: { _all: true },
        orderBy: { department: "asc" },
      }),
    ]);
    const departments = rows
      .filter((row) => row.department?.trim())
      .map((row) => ({ name: row.department!, count: row._count._all }));
    return reply.send({ data: { activeMemberCount, departments, pushConfigured: pushConfigured() } });
  });

  app.get("/admin/notification-broadcasts/member-search", {
    preHandler: [requireCapability("notification.view")],
  }, async (request, reply) => {
    const query = z.object({ search: z.string().trim().min(2).max(120) }).parse(request.query);
    const members = await prisma.member.findMany({
      where: {
        programId: request.programId,
        status: "ACTIVE",
        deletedAt: null,
        OR: [
          { id: { contains: query.search, mode: "insensitive" } },
          { email: { contains: query.search, mode: "insensitive" } },
          { firstName: { contains: query.search, mode: "insensitive" } },
          { lastName: { contains: query.search, mode: "insensitive" } },
          { department: { contains: query.search, mode: "insensitive" } },
        ],
      },
      select: { id: true, email: true, firstName: true, lastName: true, department: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { email: "asc" }],
      take: 10,
    });
    return reply.send({ data: members });
  });

  app.get("/admin/notification-broadcasts", {
    preHandler: [requireCapability("notification.view")],
  }, async (request, reply) => {
    const query = pageSchema.parse(request.query);
    const where = { programId: request.programId };
    const [rows, total] = await Promise.all([
      prisma.notificationBroadcast.findMany({
        where,
        include: { createdBy: { select: { id: true, name: true, email: true } }, _count: { select: { notifications: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.notificationBroadcast.count({ where }),
    ]);
    const ids = rows.map((row) => row.id);
    const groups = ids.length ? await prisma.notification.groupBy({
      by: ["broadcastId", "channel", "status"],
      where: { broadcastId: { in: ids } },
      _count: { _all: true },
    }) : [];
    const byBroadcast = new Map<string, Record<string, Record<string, number>>>();
    for (const group of groups) {
      if (!group.broadcastId) continue;
      const summary = byBroadcast.get(group.broadcastId) ?? {};
      const channel = summary[group.channel] ?? {};
      channel[group.status] = group._count._all;
      summary[group.channel] = channel;
      byBroadcast.set(group.broadcastId, summary);
    }
    return reply.send({
      data: {
        items: rows.map(({ _count, ...row }) => ({ ...row, notificationRows: _count.notifications, deliveryStatus: byBroadcast.get(row.id) ?? {} })),
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  });

  app.post("/admin/notification-broadcasts", {
    preHandler: [requireCapability("notification.manage")],
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
  }, async (request, reply) => {
    const body = createSchema.parse(request.body);
    const header = request.headers["idempotency-key"];
    if (typeof header !== "string" || header.trim().length < 8 || header.length > 200) {
      throw new LoyaltyError("MISSING_IDEMPOTENCY_KEY", 400);
    }
    const audience = normalizedAudience(body.audience);
    const hash = requestHash({ title: body.title, body: body.body, audience, sendPush: body.sendPush });
    const existing = await prisma.notificationBroadcast.findUnique({
      where: { programId_idempotencyKey: { programId: request.programId, idempotencyKey: header } },
      include: { createdBy: { select: { id: true, name: true, email: true } } },
    });
    if (existing) {
      if (existing.requestHash !== hash) throw new LoyaltyError("NOTIFICATION_BROADCAST_IDEMPOTENCY_CONFLICT", 409);
      if (existing.pushRequested && pushConfigured()) {
        const pending = await prisma.notification.findMany({ where: { broadcastId: existing.id, channel: "PUSH", status: "PENDING" }, select: { id: true } });
        if (pending.length) await enqueuePushNotifications(pending.map((item) => item.id));
      }
      return reply.send({ data: { broadcast: existing, idempotent: true } });
    }

    if (body.sendPush && !pushConfigured()) throw new LoyaltyError("PUSH_BROADCAST_NOT_CONFIGURED", 409);

    let result: { broadcast: BroadcastSummary; pushIds: string[]; idempotent: boolean };
    try {
      result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`notification-broadcast:${request.programId}:${header}`}))::text`;
        const raced = await tx.notificationBroadcast.findUnique({
          where: { programId_idempotencyKey: { programId: request.programId, idempotencyKey: header } },
        });
        if (raced) {
          if (raced.requestHash !== hash) throw new LoyaltyError("NOTIFICATION_BROADCAST_IDEMPOTENCY_CONFLICT", 409);
          const pending = raced.pushRequested ? await tx.notification.findMany({ where: { broadcastId: raced.id, channel: "PUSH", status: "PENDING" }, select: { id: true } }) : [];
          return { broadcast: raced, pushIds: pending.map((item) => item.id), idempotent: true };
        }

        const memberWhere: Prisma.MemberWhereInput = {
          programId: request.programId,
          status: "ACTIVE",
          deletedAt: null,
          ...(audience.type === "DEPARTMENT" ? { department: audience.department } : {}),
          ...(audience.type === "MEMBERS" ? { id: { in: audience.memberIds } } : {}),
        };
        const members = await tx.member.findMany({ where: memberWhere, select: { id: true } });
        if (audience.type === "MEMBERS" && members.length !== audience.memberIds.length) {
          throw new LoyaltyError("NOTIFICATION_BROADCAST_MEMBER_NOT_ACTIVE", 422);
        }
        if (!members.length) throw new LoyaltyError("NOTIFICATION_BROADCAST_NO_RECIPIENTS", 422);
        const memberIds = members.map((member) => member.id);
        const pushOptOuts = body.sendPush ? await tx.memberNotificationPreferences.findMany({
          where: { programId: request.programId, channel: "PUSH", optedIn: false, memberId: { in: memberIds } },
          select: { memberId: true },
        }) : [];
        const optedOut = new Set(pushOptOuts.map((preference) => preference.memberId));
        const broadcast = await tx.notificationBroadcast.create({
          data: {
            programId: request.programId,
            createdById: request.adminId,
            idempotencyKey: header,
            requestHash: hash,
            title: body.title,
            body: body.body,
            audience: audience as unknown as Prisma.InputJsonValue,
            recipientCount: members.length,
            pushRequested: body.sendPush,
          },
        });
        const createdAt = new Date();
        for (let offset = 0; offset < members.length; offset += 1000) {
          const chunk = members.slice(offset, offset + 1000);
          const notifications = chunk.flatMap(({ id: memberId }) => [
            {
              broadcastId: broadcast.id,
              memberId,
              channel: "IN_APP" as const,
              status: "SENT" as const,
              subject: body.title,
              body: body.body,
              sentAt: createdAt,
              metadata: { notificationBroadcastId: broadcast.id } as Prisma.InputJsonValue,
            },
            ...(body.sendPush ? [{
              broadcastId: broadcast.id,
              memberId,
              channel: "PUSH" as const,
              status: optedOut.has(memberId) ? "SKIPPED_OPT_OUT" as const : "PENDING" as const,
              subject: body.title,
              body: body.body,
              sentAt: null,
              error: optedOut.has(memberId) ? "Member opted out of PUSH notifications" : null,
              metadata: { notificationBroadcastId: broadcast.id } as Prisma.InputJsonValue,
            }] : []),
          ]);
          await tx.notification.createMany({ data: notifications });
        }
        await audit(request.programId, request.actor, "SEND_NOTIFICATION_BROADCAST", "notification_broadcast", broadcast.id, {
          title: body.title,
          audience,
          recipientCount: members.length,
          pushRequested: body.sendPush,
          pushOptOutCount: optedOut.size,
        }, undefined, tx);
        const pushIds = body.sendPush ? await tx.notification.findMany({
          where: { broadcastId: broadcast.id, channel: "PUSH", status: "PENDING" },
          select: { id: true },
        }).then((items) => items.map((item) => item.id)) : [];
        return { broadcast, pushIds, idempotent: false };
      }, { timeout: 30000, maxWait: 15000 });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const raced = await prisma.notificationBroadcast.findUnique({
        where: { programId_idempotencyKey: { programId: request.programId, idempotencyKey: header } },
        include: { createdBy: { select: { id: true, name: true, email: true } } },
      });
      if (!raced) throw error;
      if (raced.requestHash !== hash) throw new LoyaltyError("NOTIFICATION_BROADCAST_IDEMPOTENCY_CONFLICT", 409);
      if (raced.pushRequested) {
        const pending = await prisma.notification.findMany({ where: { broadcastId: raced.id, channel: "PUSH", status: "PENDING" }, select: { id: true } });
        await enqueuePushNotifications(pending.map((item) => item.id));
      }
      return reply.send({ data: { broadcast: raced, idempotent: true } });
    }
    if (result.pushIds.length) await enqueuePushNotifications(result.pushIds);
    const broadcast = await findBroadcast(prisma, request.programId, result.broadcast.id);
    return reply.status(result.idempotent ? 200 : 201).send({ data: { broadcast, idempotent: result.idempotent } });
  });

  app.get("/admin/notification-broadcasts/:id/recipients", {
    preHandler: [requireCapability("notification.view")],
  }, async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const query = pageSchema.extend({ search: z.string().trim().max(120).optional() }).parse(request.query);
    const broadcast = await findBroadcast(prisma, request.programId, id);
    if (!broadcast) throw new LoyaltyError("NOTIFICATION_BROADCAST_NOT_FOUND", 404);
    const where: Prisma.NotificationWhereInput = {
      broadcastId: id,
      channel: "IN_APP",
      ...(query.search ? { member: { OR: [
        { id: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
        { firstName: { contains: query.search, mode: "insensitive" } },
        { lastName: { contains: query.search, mode: "insensitive" } },
        { department: { contains: query.search, mode: "insensitive" } },
      ] } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: { member: { select: { id: true, email: true, firstName: true, lastName: true, department: true } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.notification.count({ where }),
    ]);
    const memberIds = items.map((item) => item.memberId);
    const pushRows = memberIds.length ? await prisma.notification.findMany({
      where: { broadcastId: id, channel: "PUSH", memberId: { in: memberIds } },
      select: { memberId: true, status: true, sentAt: true, error: true },
    }) : [];
    const pushByMember = new Map(pushRows.map((item) => [item.memberId, item]));
    return reply.send({
      data: {
        broadcast,
        items: items.map((item) => {
          const push = pushByMember.get(item.memberId);
          return {
            member: item.member,
            inApp: { status: item.status, sentAt: item.sentAt, readAt: item.readAt },
            push: push ? { status: push.status, sentAt: push.sentAt, error: push.error } : null,
          };
        }),
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  });

  app.post("/admin/notification-broadcasts/:id/retry-push", {
    preHandler: [requireCapability("notification.manage")],
  }, async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const broadcast = await prisma.notificationBroadcast.findFirst({ where: { id, programId: request.programId } });
    if (!broadcast) throw new LoyaltyError("NOTIFICATION_BROADCAST_NOT_FOUND", 404);
    if (!broadcast.pushRequested) throw new LoyaltyError("NOTIFICATION_BROADCAST_PUSH_NOT_REQUESTED", 409);
    if (!pushConfigured()) throw new LoyaltyError("PUSH_BROADCAST_NOT_CONFIGURED", 409);
    const optedOut = await prisma.memberNotificationPreferences.findMany({
      where: { programId: request.programId, channel: "PUSH", optedIn: false },
      select: { memberId: true },
    });
    const optedOutIds = new Set(optedOut.map((item) => item.memberId));
    const retryIds = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "NotificationBroadcast" WHERE "id" = ${id} AND "programId" = ${request.programId} FOR UPDATE`;
      const failed = await tx.notification.findMany({
        where: { broadcastId: id, channel: "PUSH", status: "FAILED", memberId: { notIn: [...optedOutIds] } },
        select: { id: true },
      });
      await tx.notification.updateMany({
        where: { broadcastId: id, channel: "PUSH", status: "FAILED", memberId: { in: [...optedOutIds] } },
        data: { status: "SKIPPED_OPT_OUT", error: "Member opted out of PUSH notifications" },
      });
      if (!failed.length) return [];
      const ids = failed.map((row) => row.id);
      await tx.notification.updateMany({ where: { id: { in: ids }, broadcastId: id, channel: "PUSH", status: "FAILED" }, data: { status: "PENDING", error: null, sentAt: null } });
      await audit(request.programId, request.actor, "SEND_NOTIFICATION_BROADCAST", "notification_broadcast", id, { operation: "RETRY_FAILED_PUSH", recipients: ids.length }, undefined, tx);
      return ids;
    });
    if (retryIds.length) await enqueuePushNotifications(retryIds);
    return reply.send({ data: { broadcastId: id, retried: retryIds.length } });
  });

  done();
}
