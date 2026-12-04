ALTER TABLE "CreditProgramPolicy" ADD COLUMN "yearlyGiveCapP" INTEGER, ADD COLUMN "yearlyGiveCapR" INTEGER;
-- Keep an existing configured ceiling for each wallet when upgrading older programs.
-- No wallet, bank, transaction, lot, or historical receipt data is changed.
UPDATE "CreditProgramPolicy" SET "yearlyGiveCapP" = "yearlyGiveCap", "yearlyGiveCapR" = "yearlyGiveCap", "yearlyGiveCap" = NULL, "timezone" = 'Asia/Ho_Chi_Minh';
