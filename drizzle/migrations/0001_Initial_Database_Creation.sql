-- Idempotent initial schema. Safe to run repeatedly (CREATE TABLE IF NOT EXISTS).
-- To add tables or columns in the future:
--   1. Create a new file: drizzle/migrations/NNNN_Short_Description.sql (next number in sequence)
--   2. Add your DDL, then append the tracking INSERT (see .claude/skills/db-migration/SKILL.md).
--   3. Run: npm run db:migrate

-- Migrations tracking table (used by scripts/db-migrate.mjs)
CREATE TABLE IF NOT EXISTS `__drizzle_migrations` (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hash TEXT NOT NULL,
  created_at NUMERIC
);

-- Users
CREATE TABLE IF NOT EXISTS `users` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `email` TEXT NOT NULL,
  `name` TEXT,
  `google_sub` TEXT NOT NULL,
  `role` TEXT NOT NULL DEFAULT 'user',
  `created_at` INTEGER NOT NULL,
  `last_login_at` INTEGER,
  `deleted_at` INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS `users_email_unique` ON `users` (`email`);
CREATE UNIQUE INDEX IF NOT EXISTS `users_google_sub_unique` ON `users` (`google_sub`);

-- Record this migration as applied
INSERT INTO `__drizzle_migrations` (hash, created_at)
SELECT '0001_Initial_Database_Creation', (unixepoch() * 1000)
WHERE NOT EXISTS (
  SELECT 1 FROM `__drizzle_migrations` WHERE hash = '0001_Initial_Database_Creation'
);
