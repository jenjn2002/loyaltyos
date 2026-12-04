BEGIN;
ALTER TABLE "CreditBulkBatch" ADD COLUMN "input" JSONB NOT NULL DEFAULT '{}';
CREATE TABLE "PointExpiryRun" (
  "id" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "pointTypeId" TEXT,
  "requestKey" TEXT,
  "force" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cutoffAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "PointExpiryRun_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PointExpiryRun_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PointExpiryRun_programId_requestKey_key" ON "PointExpiryRun"("programId", "requestKey");
CREATE INDEX "PointExpiryRun_programId_pointTypeId_createdAt_idx" ON "PointExpiryRun"("programId", "pointTypeId", "createdAt");
COMMIT;
