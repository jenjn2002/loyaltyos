import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { prisma } from "../../db.js";
import { audit } from "../../lib/audit.js";
import { createdByForEntities } from "../../lib/created-by.js";
import { LoyaltyError } from "../../lib/errors.js";
import { assertAnyCapability, requireCapability } from "../../lib/permissions.js";
import { ANNUAL_MEMBER_DATE_MODES, automationSchema } from "../../lib/occasion-schedule.js";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().default(true),
  automation: automationSchema.default({}),
  // Accepted for backwards compatibility; new events never require approval.
  requiresApproval: z.boolean().optional(),
});

const updateSchema = createSchema.partial();

async function validateDateField(programId: string, automation: z.infer<typeof automationSchema>) {
  if (!["ONBOARDING", ...ANNUAL_MEMBER_DATE_MODES].includes(automation.mode) || automation.dateField === "joinedAt") return;
  const field = await prisma.memberFieldDefinition.findFirst({ where: { programId, key: automation.dateField.slice(9), type: "DATE", isActive: true } });
  if (!field) throw new LoyaltyError("ACTIVE_MEMBER_DATE_FIELD_REQUIRED", 400);
}

export function adminEventDefinitionsRoutes(
  app: FastifyInstance,
  _opts: unknown,
  done: () => void,
): void {
  app.get(
    "/admin/event-definitions",
    { preHandler: [async request => assertAnyCapability(request, ["event.view", "event.manage"])] },
    async (request, reply) => {
      const definitions = await prisma.eventDefinition.findMany({
        where: { programId: request.programId },
        orderBy: [{ isActive: "desc" }, { key: "asc" }],
      });
      const creators = await createdByForEntities(
        request.programId,
        "event_definition",
        definitions.map((definition) => definition.id),
      );
      return reply.send({
        data: definitions.map((definition) => ({
          ...definition,
          createdBy: creators.get(definition.id) ?? null,
        })),
      });
    },
  );

  app.post(
    "/admin/event-definitions",
    { preHandler: [requireCapability("event.manage")] },
    async (request, reply) => {
      const body = createSchema.parse(request.body);
      if (["MANUAL", "EXTERNAL"].includes(body.automation.mode)) throw new LoyaltyError("EVENT_TRIGGER_MODE_NOT_SUPPORTED", 400);
      await validateDateField(request.programId, body.automation);
      const definition = await prisma.eventDefinition.create({
        data: {
          programId: request.programId,
          key: `event.${randomUUID()}`,
          name: body.name,
          description: body.description,
          isActive: body.isActive,
          automation: { ...body.automation, timezone: "Asia/Ho_Chi_Minh", leapDayPolicy: "FEB_28" },
          requiresApproval: false,
        },
      });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "event_definition", definition.id, {
        key: definition.key,
        name: definition.name,
      });
      return reply.status(201).send({ data: definition });
    },
  );

  app.patch(
    "/admin/event-definitions/:id",
    { preHandler: [requireCapability("event.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const body = updateSchema.parse(request.body);
      if (body.automation) {
        if (["MANUAL", "EXTERNAL"].includes(body.automation.mode)) throw new LoyaltyError("EVENT_TRIGGER_MODE_NOT_SUPPORTED", 400);
        await validateDateField(request.programId, body.automation);
      }
      const existing = await prisma.eventDefinition.findFirst({
        where: { id, programId: request.programId },
      });
      if (!existing) throw new LoyaltyError("EVENT_DEFINITION_NOT_FOUND", 404);
      // Changing an occasion cannot silently change the meaning of an approved campaign.
      if (body.automation || body.requiresApproval !== undefined) {
        const used = await prisma.campaign.count({ where: { programId: request.programId, eventType: existing.key, deletedAt: null } });
        if (used) throw new LoyaltyError("EVENT_IN_USE_CREATE_NEW_DEFINITION", 409);
      }
      const definition = await prisma.eventDefinition.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(body.automation ? { automation: { ...body.automation, timezone: "Asia/Ho_Chi_Minh", leapDayPolicy: "FEB_28" } } : {}),
          // Keep the legacy column writable for old clients, but new policy
          // decisions are made by campaigns.
          requiresApproval: false,
        },
      });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "event_definition", id, body);
      return reply.send({ data: definition });
    },
  );

  app.delete(
    "/admin/event-definitions/:id",
    { preHandler: [requireCapability("event.manage")] },
    async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const existing = await prisma.eventDefinition.findFirst({
        where: { id, programId: request.programId },
        select: { id: true },
      });
      if (!existing) throw new LoyaltyError("EVENT_DEFINITION_NOT_FOUND", 404);
      await prisma.eventDefinition.update({ where: { id }, data: { isActive: false } });
      await audit(request.programId, request.actor, "CONFIG_CHANGE", "event_definition", id, {
        isActive: false,
      });
      return reply.status(204).send();
    },
  );

  done();
}
