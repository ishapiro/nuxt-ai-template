-- error_logs: unhandled 5xx errors and recorded failures, read by /admin/errors.
-- app_settings: key/value app state (e.g. the Database Performance page's cached table scan).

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

CREATE TABLE IF NOT EXISTS `app_settings` (
  `key` TEXT PRIMARY KEY NOT NULL,
  `value` TEXT,
  `updated_at` INTEGER NOT NULL
);

INSERT INTO `__drizzle_migrations` (hash, created_at)
SELECT '0003_Error_Logs_And_Settings', (unixepoch() * 1000)
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE hash = '0003_Error_Logs_And_Settings');
