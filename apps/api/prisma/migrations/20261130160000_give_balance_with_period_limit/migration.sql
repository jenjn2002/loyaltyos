-- Allowance is a period cap, never an independent currency source.
-- Preserve current period counters and all historical ledger rows.
UPDATE "PointTypeDefinition" SET "giveSource" = 'BALANCE' WHERE "code" IN ('P', 'R');
