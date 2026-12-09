-- The template's whole schema: one migration for a clean start. It mirrors
-- server/utils/db/schema.ts. Idempotent (IF NOT EXISTS), so a half-applied run can be retried.
-- All timestamps are Unix SECONDS, except __drizzle_migrations.created_at (milliseconds).
--
-- To change the schema later, never edit this file once it has been applied anywhere:
--   1. Create drizzle/migrations/0002_Short_Description.sql (then 0003_…, in sequence).
--   2. Add your DDL, then the tracking INSERT (see .claude/skills/db-migration/SKILL.md).
--   3. Run: npm run db:migrate

-- Which migrations have been applied (read and written by scripts/db-migrate.mjs).
CREATE TABLE IF NOT EXISTS `__drizzle_migrations` (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hash TEXT NOT NULL,
  created_at NUMERIC
);

-- Accounts. email is stored lowercased, so lookups use users_email_unique.
-- google_sub is 'pending:<uuid>' until the person first signs in with Google.
-- session_version is bumped to sign an account out everywhere.
CREATE TABLE IF NOT EXISTS `users` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `email` TEXT NOT NULL,
  `name` TEXT,
  `google_sub` TEXT NOT NULL,
  `role` TEXT NOT NULL DEFAULT 'user',
  `created_at` INTEGER NOT NULL,
  `last_login_at` INTEGER,
  `deleted_at` INTEGER,
  `disabled_at` INTEGER,
  `password_hash` TEXT,
  `session_version` INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS `users_email_unique` ON `users` (`email`);
CREATE UNIQUE INDEX IF NOT EXISTS `users_google_sub_unique` ON `users` (`google_sub`);
CREATE INDEX IF NOT EXISTS `users_created_idx` ON `users` (`created_at`);
CREATE INDEX IF NOT EXISTS `users_last_login_idx` ON `users` (`last_login_at`);
-- Only the admin rows: the last-admin guard asks "is there another active admin?" on every
-- demote, disable and delete, and must not read the whole table to answer.
CREATE INDEX IF NOT EXISTS `users_admin_idx` ON `users` (`id`) WHERE `role` = 'admin';

-- One-time sign-in codes. Only the SHA-256 of the code is stored. browser_nonce ties a code to
-- the browser that asked for it, so nobody else can spend its attempts.
CREATE TABLE IF NOT EXISTS `email_verifications` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `email` TEXT NOT NULL,
  `purpose` TEXT NOT NULL DEFAULT 'login',
  `code_hash` TEXT NOT NULL,
  `browser_nonce` TEXT NOT NULL,
  `expires_at` INTEGER NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `ip_address` TEXT,
  `consumed_at` INTEGER,
  `created_at` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `email_verifications_email_idx` ON `email_verifications` (`email`, `created_at`);
CREATE INDEX IF NOT EXISTS `email_verifications_ip_idx` ON `email_verifications` (`ip_address`, `created_at`);
CREATE INDEX IF NOT EXISTS `email_verifications_created_idx` ON `email_verifications` (`created_at`);

-- Which mail domains Google hosts (cached MX lookups).
CREATE TABLE IF NOT EXISTS `email_domains` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `domain` TEXT NOT NULL,
  `is_google` INTEGER NOT NULL DEFAULT 0,
  `checked_at` INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `email_domains_domain_unique` ON `email_domains` (`domain`);

-- Sign-in attempts and password changes: the attempt limiter and the audit trail in one.
CREATE TABLE IF NOT EXISTS `password_events` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `email` TEXT NOT NULL,
  `user_id` INTEGER,
  `actor_user_id` INTEGER,
  `kind` TEXT NOT NULL,
  `ip_address` TEXT,
  `created_at` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `password_events_email_idx` ON `password_events` (`email`, `created_at`);
CREATE INDEX IF NOT EXISTS `password_events_ip_idx` ON `password_events` (`ip_address`, `created_at`);
CREATE INDEX IF NOT EXISTS `password_events_user_idx` ON `password_events` (`user_id`);
CREATE INDEX IF NOT EXISTS `password_events_created_idx` ON `password_events` (`created_at`);

-- Unhandled 5xx errors and recorded failures, read by /admin/errors.
CREATE TABLE IF NOT EXISTS `error_logs` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `source` TEXT NOT NULL,
  `method` TEXT,
  `path` TEXT,
  `status_code` INTEGER,
  `message` TEXT NOT NULL,
  `detail` TEXT,
  `user_id` INTEGER,
  `created_at` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `error_logs_created_idx` ON `error_logs` (`created_at`);
CREATE INDEX IF NOT EXISTS `error_logs_source_created_idx` ON `error_logs` (`source`, `created_at`);
CREATE INDEX IF NOT EXISTS `error_logs_user_created_idx` ON `error_logs` (`user_id`, `created_at`);

-- Key/value app state (e.g. the Database Performance page's cached table scan).
CREATE TABLE IF NOT EXISTS `app_settings` (
  `key` TEXT PRIMARY KEY NOT NULL,
  `value` TEXT,
  `updated_at` INTEGER NOT NULL
);

-- Record this migration as applied.
INSERT INTO `__drizzle_migrations` (hash, created_at)
SELECT '0001_Initial_Database_Creation', (unixepoch() * 1000)
WHERE NOT EXISTS (
  SELECT 1 FROM `__drizzle_migrations` WHERE hash = '0001_Initial_Database_Creation'
);
