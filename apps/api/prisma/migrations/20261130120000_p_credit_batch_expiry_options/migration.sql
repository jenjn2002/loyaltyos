ALTER TABLE "PointTypeDefinition"
ADD COLUMN "expiryOptionsDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

-- Existing P credits keep their already-recorded lot expiries. New grants are
-- assigned an expiry date at the time each batch is seeded to a member.
UPDATE "PointTypeDefinition"
SET "expiryMode" = 'PER_GRANT', "expiryDays" = NULL,
    "expiryOptionsDays" = ARRAY[180, 365]::INTEGER[]
WHERE "code" = 'P';
