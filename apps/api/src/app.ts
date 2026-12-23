import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  createBullMQMetrics,
  createFastifyMetricsPlugin,
  createHttpMetrics,
  createMetricsRegistry,
  Registry,
  setupDefaultMetrics,
} from "@loyaltyos/telemetry";
import Fastify from "fastify";

import { prisma } from "./db.js";
import { getBusinessMetricsRegistry } from "./lib/business-metrics.js";
import { errorHandler } from "./lib/error-handler.js";
import { authPlugin } from "./plugins/auth.js";
import { adminApiAccessRoutes } from "./routes/admin/api-access.js";
import { adminAuthRoutes } from "./routes/admin/auth.js";
import { adminDashboardRoutes } from "./routes/admin/dashboard.js";
import { adminBadgesRoutes } from "./routes/admin/badges.js";
import { adminCampaignsRoutes } from "./routes/admin/campaigns.js";
import { adminCoalitionRoutes } from "./routes/admin/coalition.js";
import { adminCouponsRoutes } from "./routes/admin/coupons.js";
import { adminCreditUsersRoutes } from "./routes/admin/credit-users.js";
import { adminEventDefinitionsRoutes } from "./routes/admin/event-definitions.js";
import { adminDocumentationRoutes, publicDocumentationRoutes } from "./routes/documentation.js";
import { adminExportsRoutes } from "./routes/admin/exports.js";
import { adminGiftCardsRoutes } from "./routes/admin/giftcards.js";
import { adminLogsRoutes } from "./routes/admin/logs.js";
import { adminMemberFieldsRoutes } from "./routes/admin/member-fields.js";
import { adminNotificationsRoutes } from "./routes/admin/notifications.js";
import { adminNotificationBroadcastRoutes } from "./routes/admin/notification-broadcasts.js";
import { adminProgramsRoutes } from "./routes/admin/programs.js";
import { adminAttachmentRoutes } from "./routes/admin/attachments.js";
import { adminRewardsRoutes } from "./routes/admin/rewards.js";
import { adminSegmentsRoutes } from "./routes/admin/segments.js";
import { yearEndAwardsRoutes } from "./routes/admin/year-end-awards.js";
import { bulkSeedRoutes } from "./routes/admin/bulk-seed.js";
import { rewardReceiptScheduleRoutes } from "./routes/admin/reward-receipt-schedules.js";
import { programBookRoutes } from "./routes/admin/program-book.js";
import { adminSettingsRoutes } from "./routes/admin/settings.js";
import { adminTiersRoutes } from "./routes/admin/tiers.js";
import { authRoutes } from "./routes/auth.js";
import { publicBrandingRoutes, programBrandingRoutes } from "./routes/branding.js";
import { campaignClaimsRoutes } from "./routes/campaign-claims.js";
import { checkInRoutes } from "./routes/check-ins.js";
import { coalitionRoutes } from "./routes/coalition.js";
import { couponsRoutes } from "./routes/coupons.js";
import { creditsRoutes } from "./routes/credits.js";
import { eventsRoutes } from "./routes/events.js";
import { giftCardsRoutes } from "./routes/giftcards.js";
import { healthRoutes } from "./routes/health.js";
import { membersRoutes } from "./routes/members.js";
import { pointTypesRoutes } from "./routes/point-types.js";
import { rewardsRoutes } from "./routes/rewards.js";
import { statsRoutes } from "./routes/stats.js";

interface BullMQMetricsExport {
  bullmqQueueDepth: { set: (labels: Record<string, string>, val: number) => void };
  bullmqJobDuration: { observe: (labels: Record<string, string>, val: number) => void };
  bullmqJobCounter: { inc: (labels: Record<string, string>) => void };
}

let metricsExports: BullMQMetricsExport | null = null;

export function getBullMQMetrics(): BullMQMetricsExport | null {
  return metricsExports;
}

export async function buildApp(opts: { logger?: boolean } = {}) {
  const enableLogger = opts.logger ?? process.env.LOG_LEVEL !== "silent";

  const app = Fastify({
    logger: enableLogger
      ? {
          level: process.env.LOG_LEVEL ?? "info",
          redact: {
            paths: ["req.body.code", "req.body.giftCardCode", "*.code", "req.headers.authorization", "req.headers.cookie", "req.headers['x-api-key']"],
            censor: "[REDACTED]",
          },
        }
      : false,
    genReqId: () => crypto.randomUUID(),
  });

  // Metrics (before plugins to capture all traffic)
  const metricsRegistry = createMetricsRegistry();
  setupDefaultMetrics(metricsRegistry, "loyaltyos-api");
  const httpMetrics = createHttpMetrics(metricsRegistry);
  const bullmqMetrics = createBullMQMetrics(metricsRegistry);
  metricsExports = bullmqMetrics;

  // Merge HTTP + business registries for the /metrics endpoint
  const mergedRegistry = Registry.merge([metricsRegistry, getBusinessMetricsRegistry()]);

  // Security headers (helmet)
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });

  // CORS — whitelist from env var, default to restrictive
  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",").map((s) => s.trim())
    : process.env.CORS_ORIGIN
      ? [process.env.CORS_ORIGIN]
      : null;

  await app.register(cors, {
    origin: corsOrigins ?? (process.env.NODE_ENV === "production" ? false : true),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-API-Key",
      "X-Program-Id",
      "Idempotency-Key",
    ],
    exposedHeaders: ["X-Export-Row-Count"],
    maxAge: 86400,
  });

  // Rate limiting — global default
  await app.register(rateLimit, {
    max: 1000,
    timeWindow: "1 minute",
    keyGenerator: (req) => {
      return (req.headers["x-api-key"] as string | undefined) ?? req.ip;
    },
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "LoyaltyOS API",
        version: "0.1.0",
        description: "Open source customer loyalty platform — REST API",
      },
      components: {
        securitySchemes: {
          apiKey: {
            type: "apiKey",
            name: "X-API-Key",
            in: "header",
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: "/docs",
  });

  // Error handling (must be set before routes to apply globally)
  app.setErrorHandler(errorHandler);

  // Telemetry — exposes /metrics and records HTTP stats
  await app.register(createFastifyMetricsPlugin, {
    registry: { registry: mergedRegistry, ...httpMetrics, ...bullmqMetrics },
  });

  // Public routes (before auth plugin)
  await app.register(authRoutes, { prefix: "/api/v1" });
  await app.register(publicBrandingRoutes, { prefix: "/api/v1" });

  // Public documentation contains only published customer-facing articles.
  await app.register(publicDocumentationRoutes, { prefix: "/api/v1" });

  // Custom plugins
  await app.register(authPlugin);

  // Protected routes (after auth plugin)
  // Login/logout are explicitly allow-listed by the auth plugin; /admin/me and
  // permission endpoints now receive the authenticated request context.
  await app.register(adminAuthRoutes, { prefix: "/api/v1" });
  await app.register(programBrandingRoutes, { prefix: "/api/v1" });
  await app.register(adminDashboardRoutes, { prefix: "/api/v1" });
  await app.register(adminDocumentationRoutes, { prefix: "/api/v1" });
  await app.register(healthRoutes, { prefix: "/" });
  await app.register(membersRoutes, { prefix: "/api/v1" });
  await app.register(campaignClaimsRoutes, { prefix: "/api/v1" });
  await app.register(checkInRoutes, { prefix: "/api/v1" });
  await app.register(pointTypesRoutes, { prefix: "/api/v1" });
  await app.register(eventsRoutes, { prefix: "/api/v1" });
  await app.register(adminCampaignsRoutes, { prefix: "/api/v1" });
  await app.register(statsRoutes, { prefix: "/api/v1" });
  await app.register(adminSegmentsRoutes, { prefix: "/api/v1" });
  await app.register(yearEndAwardsRoutes, { prefix: "/api/v1" });
  await app.register(bulkSeedRoutes, { prefix: "/api/v1" });
  await app.register(rewardReceiptScheduleRoutes, { prefix: "/api/v1" });
  await app.register(programBookRoutes, { prefix: "/api/v1" });
  await app.register(adminSettingsRoutes, { prefix: "/api/v1" });
  await app.register(adminApiAccessRoutes, { prefix: "/api/v1" });
  await app.register(adminBadgesRoutes, { prefix: "/api/v1" });
  await app.register(adminTiersRoutes, { prefix: "/api/v1" });
  await app.register(adminCouponsRoutes, { prefix: "/api/v1" });
  await app.register(adminCreditUsersRoutes, { prefix: "/api/v1" });
  await app.register(adminEventDefinitionsRoutes, { prefix: "/api/v1" });
  await app.register(adminExportsRoutes, { prefix: "/api/v1" });
  await app.register(adminGiftCardsRoutes, { prefix: "/api/v1" });
  await app.register(adminLogsRoutes, { prefix: "/api/v1" });
  await app.register(adminMemberFieldsRoutes, { prefix: "/api/v1" });
  await app.register(adminNotificationsRoutes, { prefix: "/api/v1" });
  await app.register(adminNotificationBroadcastRoutes, { prefix: "/api/v1" });
  await app.register(couponsRoutes, { prefix: "/api/v1" });
  await app.register(creditsRoutes, { prefix: "/api/v1" });
  await app.register(giftCardsRoutes, { prefix: "/api/v1" });
  await app.register(rewardsRoutes, { prefix: "/api/v1" });
  await app.register(adminRewardsRoutes, { prefix: "/api/v1" });
  await app.register(coalitionRoutes, { prefix: "/api/v1" });
  await app.register(adminCoalitionRoutes, { prefix: "/api/v1" });
  await app.register(adminProgramsRoutes, { prefix: "/api/v1" });
  await app.register(adminAttachmentRoutes, { prefix: "/api/v1" });

  return app;
}

export { prisma };
