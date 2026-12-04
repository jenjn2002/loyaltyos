BEGIN;
ALTER TABLE "PointBankCycle" ADD COLUMN "repeatTimezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh';
UPDATE "PointBankCycle" c SET "repeatTimezone" = p.timezone
FROM "CreditProgramPolicy" p WHERE p."programId" = c."programId";
-- Keep all existing period boundaries, anchors and accounting unchanged.
COMMIT;
