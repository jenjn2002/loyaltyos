-- Current policy: only the unallocated bank is cleared at every period end.
UPDATE "PointBankCycle" SET "clearBankOnClose" = true WHERE "status" = 'OPEN';
ALTER TABLE "PointBankCycle" ALTER COLUMN "clearBankOnClose" SET DEFAULT true;

-- Both built-in wallets must consume the total bank when points are seeded.
UPDATE "PointTypeDefinition" SET "bankEnabled" = true WHERE "code" IN ('P', 'R');
