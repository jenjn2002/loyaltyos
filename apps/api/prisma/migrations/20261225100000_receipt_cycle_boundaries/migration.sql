-- Existing first-date schedules keep their dates and behavior; new schedules store explicit cycles.
ALTER TABLE "RewardReceiptSchedule" ADD COLUMN "startsOn" TEXT, ADD COLUMN "endsOn" TEXT,
 ADD COLUMN "receiptMonth" INTEGER, ADD COLUMN "receiptDay" INTEGER;
ALTER TABLE "RewardReceiptSchedule" ADD CONSTRAINT "RewardReceiptSchedule_cycle_check" CHECK (
 ("startsOn" IS NULL AND "endsOn" IS NULL AND "receiptMonth" IS NULL AND "receiptDay" IS NULL)
 OR ("startsOn" IS NOT NULL AND (
  ("repeatIntervalMonths"=0 AND "endsOn" IS NOT NULL AND "endsOn">="startsOn" AND "firstReceiptDate"="endsOn" AND "receiptMonth" IS NULL AND "receiptDay" IS NULL)
  OR ("repeatIntervalMonths">0 AND "endsOn" IS NULL AND "receiptMonth" IS NOT NULL AND "receiptMonth" BETWEEN 1 AND "repeatIntervalMonths" AND "receiptDay" IS NOT NULL AND "receiptDay" BETWEEN 1 AND 31)
 )));
