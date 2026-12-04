-- Preserve the agreed next boundary of existing cycles; future cycles retain
-- this original day instead of adopting a short month's clamped day.
ALTER TABLE "PointBankCycle" ADD COLUMN "repeatAnchorAt" TIMESTAMP(3);
UPDATE "PointBankCycle" SET "repeatAnchorAt" = "endsAt"
WHERE "repeatIntervalMonths" > 0 AND "status" = 'OPEN';
