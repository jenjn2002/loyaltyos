-- The previous SUPER_ADMIN role was the single program owner. Preserve those
-- accounts as Owners while reserving SUPER_ADMIN for the P&O policy role.
UPDATE "AdminUser" SET "role" = 'OWNER' WHERE "role" = 'SUPER_ADMIN';
UPDATE "AdminRolePermission" SET "role" = 'OWNER' WHERE "role" = 'SUPER_ADMIN';
UPDATE "CreditSettingPermission" SET "role" = 'OWNER' WHERE "role" = 'SUPER_ADMIN';
UPDATE "ApprovalWorkflowAssignee" SET "role" = 'OWNER' WHERE "role" = 'SUPER_ADMIN';

UPDATE "CustomFunctionDefinition"
SET "readRoles" = array_replace("readRoles", 'SUPER_ADMIN', 'OWNER'),
    "writeRoles" = array_replace("writeRoles", 'SUPER_ADMIN', 'OWNER');
