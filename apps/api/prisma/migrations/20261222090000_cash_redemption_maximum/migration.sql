-- Company policy now defines an upper bound per cash redemption. Preserve its configured value.
ALTER TABLE "CreditProgramPolicy" RENAME COLUMN "minimumCashCredits" TO "maximumCashCredits";
