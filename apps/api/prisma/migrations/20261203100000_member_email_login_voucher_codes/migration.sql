BEGIN;
CREATE UNIQUE INDEX "Member_programId_email_normalized_key" ON "Member" ("programId", lower(btrim("email"))) WHERE "email" IS NOT NULL;
-- Stage normalized aliases to allow swapping old usernames without transient collisions.
UPDATE "MemberCredential" c SET "usernameNormalized" = repeat('_', 321) || c.id
FROM "Member" m WHERE m.id=c."memberId" AND m.email IS NOT NULL;
UPDATE "MemberCredential" c SET username=lower(btrim(m.email)), "usernameNormalized"=lower(btrim(m.email))
FROM "Member" m WHERE m.id=c."memberId" AND m.email IS NOT NULL;
ALTER TABLE "Reward" ADD COLUMN "voucherCodesEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Coupon" ADD COLUMN "rewardId" TEXT, ADD COLUMN "assignedRedemptionId" TEXT;
CREATE UNIQUE INDEX "Coupon_assignedRedemptionId_key" ON "Coupon"("assignedRedemptionId");
CREATE INDEX "Coupon_programId_rewardId_assignedRedemptionId_idx" ON "Coupon"("programId","rewardId","assignedRedemptionId");
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "Reward"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_assignedRedemptionId_fkey" FOREIGN KEY ("assignedRedemptionId") REFERENCES "RewardRedemption"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
