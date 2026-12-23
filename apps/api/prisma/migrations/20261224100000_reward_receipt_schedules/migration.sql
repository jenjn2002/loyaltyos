CREATE TABLE "RewardReceiptSchedule" (
 "id" TEXT PRIMARY KEY, "programId" TEXT NOT NULL REFERENCES "Program"("id") ON DELETE RESTRICT,
 "firstReceiptDate" TEXT NOT NULL, "repeatIntervalMonths" INTEGER NOT NULL DEFAULT 0,
 "status" TEXT NOT NULL DEFAULT 'ACTIVE', "requestKey" TEXT NOT NULL, "createdBy" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "stoppedAt" TIMESTAMP(3), "stoppedBy" TEXT, "stopReason" TEXT,
 CONSTRAINT "RewardReceiptSchedule_repeat_check" CHECK ("repeatIntervalMonths" IN (0,1,3,6,12)),
 CONSTRAINT "RewardReceiptSchedule_status_check" CHECK ("status" IN ('ACTIVE','STOPPED'))
);
CREATE UNIQUE INDEX "RewardReceiptSchedule_programId_requestKey_key" ON "RewardReceiptSchedule"("programId","requestKey");
CREATE UNIQUE INDEX "RewardReceiptSchedule_one_active" ON "RewardReceiptSchedule"("programId") WHERE "status"='ACTIVE';
CREATE INDEX "RewardReceiptSchedule_programId_createdAt_idx" ON "RewardReceiptSchedule"("programId","createdAt");
ALTER TABLE "RewardRedemption" ADD COLUMN "receiptScheduleId" TEXT REFERENCES "RewardReceiptSchedule"("id") ON DELETE RESTRICT,
 ADD COLUMN "receiptDecision" TEXT, ADD COLUMN "receiptDecidedAt" TIMESTAMP(3), ADD COLUMN "receiptDecidedBy" TEXT;
ALTER TABLE "RewardRedemption" ADD CONSTRAINT "RewardRedemption_receiptDecision_check" CHECK ("receiptDecision" IS NULL OR "receiptDecision" IN ('CONTINUE','CANCELLED'));
CREATE INDEX "RewardRedemption_receipt_review_idx" ON "RewardRedemption"("receiptScheduleId","fulfillmentStatus","receiptDecision");
-- Preserve configured company schedules and every already-confirmed receipt date.
INSERT INTO "RewardReceiptSchedule" ("id","programId","firstReceiptDate","repeatIntervalMonths","requestKey","createdBy")
SELECT 'legacy-receipt-'||"programId", "programId",
 to_char(LEAST("redemptionAnchorDate"::date + ("receiptDayOfCycle"-1), ("redemptionAnchorDate"::date + make_interval(months => "redemptionCycleMonths") - interval '1 day')::date),'YYYY-MM-DD'),
 "redemptionCycleMonths", 'legacy-migration', 'SYSTEM'
FROM "CreditProgramPolicy" WHERE "redemptionCycleMonths" IN (1,3,6,12) AND "redemptionAnchorDate" IS NOT NULL AND "receiptDayOfCycle" > 0;
UPDATE "RewardRedemption" rr SET "receiptScheduleId"=s."id"
FROM "Reward" r, "RewardReceiptSchedule" s
WHERE rr."rewardId"=r."id" AND r."programId"=s."programId" AND rr."receiptAt" IS NOT NULL;
