ALTER TYPE "AuditAction" ADD VALUE 'SEND_NOTIFICATION_BROADCAST';

CREATE TABLE "NotificationBroadcast" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "createdById" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" JSONB NOT NULL,
    "recipientCount" INTEGER NOT NULL,
    "pushRequested" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationBroadcast_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Notification" ADD COLUMN "broadcastId" TEXT;

CREATE UNIQUE INDEX "NotificationBroadcast_programId_idempotencyKey_key"
ON "NotificationBroadcast"("programId", "idempotencyKey");

CREATE INDEX "NotificationBroadcast_programId_createdAt_idx"
ON "NotificationBroadcast"("programId", "createdAt");

CREATE INDEX "Notification_broadcastId_channel_status_idx"
ON "Notification"("broadcastId", "channel", "status");

CREATE UNIQUE INDEX "Notification_broadcastId_memberId_channel_key"
ON "Notification"("broadcastId", "memberId", "channel");

ALTER TABLE "NotificationBroadcast"
ADD CONSTRAINT "NotificationBroadcast_programId_fkey"
FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationBroadcast"
ADD CONSTRAINT "NotificationBroadcast_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Notification"
ADD CONSTRAINT "Notification_broadcastId_fkey"
FOREIGN KEY ("broadcastId") REFERENCES "NotificationBroadcast"("id") ON DELETE SET NULL ON UPDATE CASCADE;
