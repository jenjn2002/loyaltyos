-- Use English for new administrator accounts; preserve all saved preferences.
ALTER TABLE "AdminUser" ALTER COLUMN "locale" SET DEFAULT 'en-US';
