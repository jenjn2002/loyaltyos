BEGIN;

-- AlterTable
ALTER TABLE "CreditBulkBatch" ADD COLUMN     "idempotencyKey" TEXT, ADD COLUMN "requestHash" TEXT;

-- AlterTable
ALTER TABLE "Reward" ADD COLUMN     "creditPrice" INTEGER,
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "deliveryInstructions" TEXT,
ADD COLUMN     "faceValueMinor" INTEGER,
ADD COLUMN     "legacyExchangeRateId" TEXT,
ADD COLUMN     "rewardType" TEXT NOT NULL DEFAULT 'VOUCHER';

-- AlterTable
ALTER TABLE "RewardRedemption" ADD COLUMN     "cashValueMinor" DECIMAL(20,0),
ADD COLUMN     "creditValueVersionId" TEXT,
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "documentNumber" TEXT,
ADD COLUMN     "receiptAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CreditProgramPolicy" (
    "programId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "yearlyGiveCap" INTEGER,
    "minimumCashCredits" INTEGER,
    "defaultPExpiryDays" INTEGER NOT NULL DEFAULT 365,
    "redemptionCycleMonths" INTEGER NOT NULL DEFAULT 0,
    "redemptionAnchorDate" TEXT,
    "receiptDayOfCycle" INTEGER,
    "announcement" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditProgramPolicy_pkey" PRIMARY KEY ("programId")
);

-- CreateTable
CREATE TABLE "CreditValueVersion" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "valueMinor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditValueVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardRedemptionPayment" (
    "id" TEXT NOT NULL,
    "redemptionId" TEXT NOT NULL,
    "pointTypeId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "RewardRedemptionPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CreditValueVersion_programId_effectiveAt_idx" ON "CreditValueVersion"("programId", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "CreditValueVersion_programId_effectiveAt_key" ON "CreditValueVersion"("programId", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "RewardRedemptionPayment_transactionId_key" ON "RewardRedemptionPayment"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "RewardRedemptionPayment_redemptionId_pointTypeId_key" ON "RewardRedemptionPayment"("redemptionId", "pointTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditBulkBatch_programId_idempotencyKey_key" ON "CreditBulkBatch"("programId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Reward_legacyExchangeRateId_key" ON "Reward"("legacyExchangeRateId");

-- CreateIndex
CREATE UNIQUE INDEX "RewardRedemption_documentNumber_key" ON "RewardRedemption"("documentNumber");

-- AddForeignKey
ALTER TABLE "RewardRedemption" ADD CONSTRAINT "RewardRedemption_creditValueVersionId_fkey" FOREIGN KEY ("creditValueVersionId") REFERENCES "CreditValueVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditProgramPolicy" ADD CONSTRAINT "CreditProgramPolicy_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditValueVersion" ADD CONSTRAINT "CreditValueVersion_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardRedemptionPayment" ADD CONSTRAINT "RewardRedemptionPayment_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "RewardRedemption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardRedemptionPayment" ADD CONSTRAINT "RewardRedemptionPayment_pointTypeId_fkey" FOREIGN KEY ("pointTypeId") REFERENCES "PointTypeDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardRedemptionPayment" ADD CONSTRAINT "RewardRedemptionPayment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "CustomPointTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Preserve all historical accounting; these are projections for the new Redeem flow.
UPDATE "Reward" r SET "creditPrice" = p.price
FROM (SELECT "rewardId", MIN(amount) AS price FROM "RewardPointPrice" GROUP BY "rewardId" HAVING MIN(amount) = MAX(amount)) p
WHERE r.id = p."rewardId";
UPDATE "Reward" SET "rewardType" = 'PHYSICAL_GIFT' WHERE category = 'PHYSICAL_PRODUCT';

INSERT INTO "RewardRedemptionPayment" (id, "redemptionId", "pointTypeId", "transactionId", amount)
SELECT 'legacy_payment_' || id, id, "pointTypeId", "pointTransactionId", "pointsSpent"
FROM "RewardRedemption" WHERE "pointTypeId" IS NOT NULL AND "pointTransactionId" IS NOT NULL;

INSERT INTO "CreditProgramPolicy" ("programId", "defaultPExpiryDays", "updatedAt")
SELECT "programId", CASE WHEN 365 = ANY("expiryOptionsDays") THEN 365 ELSE COALESCE("expiryOptionsDays"[1], 365) END, CURRENT_TIMESTAMP
FROM "PointTypeDefinition" WHERE code = 'P';

UPDATE "PointTypeDefinition" SET "allowNegativeBalance" = false, "requireGiveMessage" = true,
 "exchangeable" = false, "cashEligible" = (code = 'P') WHERE code IN ('P', 'R');
UPDATE "PointTypeDefinition" SET "expiryWarningDays" = array_append("expiryWarningDays", 15) WHERE code = 'P' AND NOT (15 = ANY("expiryWarningDays"));
UPDATE "PointTypeDefinition" SET color = '#eab308' WHERE code = 'P' AND color = '#2563eb';
UPDATE "PointTypeDefinition" SET color = '#2563eb' WHERE code = 'R' AND color = '#7c3aed';
UPDATE "PointTransferRule" t SET "isActive" = false FROM "PointTypeDefinition" d WHERE t."destinationPointTypeId" = d.id AND d.code <> 'R';
UPDATE "PointTransferRule" t SET "sourceAmount" = 1, "destinationAmount" = 1 FROM "PointTypeDefinition" d WHERE t."destinationPointTypeId" = d.id AND d.code = 'R';

-- Fixed voucher policies already configured by the company become Collection rewards.
-- Unconfigured variable rates remain accounting history and are not assigned a price.
INSERT INTO "Reward" (id, "programId", name, "rewardType", "creditPrice", "pointsCost", "faceValueMinor", currency, "legacyExchangeRateId", "isActive", "updatedAt")
SELECT 'voucher_reward_' || id, "programId", "payoutMechanism", CASE WHEN "payoutType" = 'CASH' THEN 'CASH' ELSE 'VOUCHER' END,
 "creditCost", "creditCost", "voucherValueMinor", currency, id, "isActive", CURRENT_TIMESTAMP
FROM "PointExchangeRate" WHERE "isActive" = true AND "creditCost" > 0 AND "voucherValueMinor" > 0 AND ("expiresAt" IS NULL OR "expiresAt" > CURRENT_TIMESTAMP);
INSERT INTO "RewardPointPrice" (id, "rewardId", "programId", "pointTypeId", amount, "updatedAt")
SELECT 'voucher_price_' || r.id || '_' || p.id, r.id, r."programId", p.id, r."creditPrice", CURRENT_TIMESTAMP
FROM "Reward" r JOIN "PointTypeDefinition" p ON p."programId" = r."programId" AND p.code IN ('P','R')
WHERE r."legacyExchangeRateId" IS NOT NULL AND (r."rewardType" <> 'CASH' OR p.code = 'P');

COMMIT;
