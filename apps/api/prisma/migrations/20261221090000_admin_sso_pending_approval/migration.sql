-- Distinguish verified SSO signup requests from administrators deactivated later.
ALTER TABLE "AdminUser" ADD COLUMN "ssoPendingApproval" BOOLEAN NOT NULL DEFAULT false;

-- Recover existing first-login SSO requests without re-opening approved accounts.
UPDATE "AdminUser" AS u
SET "ssoPendingApproval" = true
WHERE u."isActive" = false AND u."lastLoginAt" IS NULL AND u.role <> 'OWNER'
  AND EXISTS (
    SELECT 1 FROM "AuditLog" AS created
    WHERE created."programId" = u."programId" AND created."entityType" = 'admin_user'
      AND created."entityId" = u.id AND created.diff->>'source' = 'microsoft'
      AND created.diff->>'pendingApproval' = 'true'
      AND NOT EXISTS (
        SELECT 1 FROM "AuditLog" AS approved
        WHERE approved."programId" = u."programId" AND approved."entityType" = 'admin_user'
          AND approved."entityId" = u.id AND approved."createdAt" >= created."createdAt"
          AND approved.diff->>'isActive' = 'true'
      )
  );
ALTER TABLE "AdminUser" ADD CONSTRAINT "AdminUser_pending_sso_inactive_check"
  CHECK (NOT "ssoPendingApproval" OR NOT "isActive");
CREATE INDEX "AdminUser_programId_ssoPendingApproval_idx" ON "AdminUser"("programId", "ssoPendingApproval");
