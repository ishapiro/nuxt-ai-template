-- Revocable sessions, optional passwords, emailed sign-in codes.
-- users: disabled_at, password_hash, session_version (bumped to sign an account out everywhere).
-- Emails are stored lowercased so lookups can use users_email_unique.

ALTER TABLE `users` ADD COLUMN `disabled_at` INTEGER;
ALTER TABLE `users` ADD COLUMN `password_hash` TEXT;
ALTER TABLE `users` ADD COLUMN `session_version` INTEGER NOT NULL DEFAULT 0;
UPDATE `users` SET `email` = lower(trim(`email`)) WHERE `email` <> lower(trim(`email`));
CREATE INDEX IF NOT EXISTS `users_created_idx` ON `users` (`created_at`);
CREATE INDEX IF NOT EXISTS `users_last_login_idx` ON `users` (`last_login_at`);
-- Only the admin rows: the last-admin guard asks "is there another active admin?" on every
-- demote, disable and delete, and must not read the whole table to answer.
CREATE INDEX IF NOT EXISTS `users_admin_idx` ON `users` (`id`) WHERE `role` = 'admin';

CREATE TABLE IF NOT EXISTS `email_verifications` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `email` TEXT NOT NULL,
  `purpose` TEXT NOT NULL DEFAULT 'login',
  `code_hash` TEXT NOT NULL,
  `expires_at` INTEGER NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `ip_address` TEXT,
  `consumed_at` INTEGER,
  `created_at` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `email_verifications_email_idx` ON `email_verifications` (`email`, `created_at`);
CREATE INDEX IF NOT EXISTS `email_verifications_ip_idx` ON `email_verifications` (`ip_address`, `created_at`);
CREATE INDEX IF NOT EXISTS `email_verifications_created_idx` ON `email_verifications` (`created_at`);

CREATE TABLE IF NOT EXISTS `email_domains` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `domain` TEXT NOT NULL,
  `is_google` INTEGER NOT NULL DEFAULT 0,
  `checked_at` INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `email_domains_domain_unique` ON `email_domains` (`domain`);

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

INSERT INTO `__drizzle_migrations` (hash, created_at)
SELECT '0002_Auth_And_Users', (unixepoch() * 1000)
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE hash = '0002_Auth_And_Users');
