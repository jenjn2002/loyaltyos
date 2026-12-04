-- Optional maximum Give limits distinguish NULL (unlimited) from 0 (blocked).
-- Keep every other configuration check unchanged and preserve existing values.
ALTER TABLE "PointTypeDefinition"
  DROP CONSTRAINT "PointTypeDefinition_positive_config_check",
  ADD CONSTRAINT "PointTypeDefinition_positive_config_check"
    CHECK (
      ("expiryDays" IS NULL OR "expiryDays" > 0)
      AND ("allowanceAmount" IS NULL OR "allowanceAmount" >= 0)
      AND "allowanceCycleDays" > 0
      AND ("pairLimit" IS NULL OR "pairLimit" >= 0)
      AND "pairLimitPeriodDays" > 0
      AND "maxRecipients" > 0
    );
