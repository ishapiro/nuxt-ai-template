---
name: db-migration
description: Add or change a D1 table or column - edit schema.ts, db:generate scratch output, hand-author drizzle/migrations/NNNN_Name.sql with the tracker insert, ALTER TABLE vs rebuild rules, index and query-plan checks. Load before any schema or migration change.
---

# Database migrations

- **Flow:** edit `server/utils/db/schema.ts` → `npm run db:generate` writes a **scratch** file to `drizzle/` (its own auto-numbering, a drifting `drizzle/meta/` snapshot). Copy the DDL from it, then **hand-author** the real migration as `drizzle/migrations/NNNN_Name.sql` (sequential, next after the last file). End it with the conditional tracker insert:
  ```sql
  INSERT INTO __drizzle_migrations (hash, created_at)
  SELECT 'NNNN_Name', (unixepoch() * 1000)
  WHERE NOT EXISTS (SELECT 1 FROM __drizzle_migrations WHERE hash = 'NNNN_Name');
  ```
  Delete the scratch `drizzle/*.sql` and `drizzle/meta` changes afterward. Apply locally with `npm run db:migrate`; production (`db:migrate:remote`) is run by the user — check with `npm run db:migrate:check` (exit 2 = pending) and say so in the hand-off.
- **Numbering:** the template ships one migration, `0001_Initial_Database_Creation.sql`, holding its whole schema. Your first is `0002_…`. Once a database anywhere has applied a file, never edit it; add the next number.
- **Timestamps:** `mode:'timestamp'` columns are Unix **seconds** (`unixepoch()`), NOT ms. Only `__drizzle_migrations.created_at` uses ms.
- **ALTER vs rebuild:** D1 (SQLite 3.35+) supports `ALTER TABLE ... ADD COLUMN` / `DROP COLUMN` / `RENAME COLUMN` — prefer them. A create→copy→drop→rename rebuild of a table that other tables reference fails with `FOREIGN KEY constraint failed` at commit (`PRAGMA foreign_keys=OFF` / `defer_foreign_keys=ON` don't help: D1 runs each migration in one implicit transaction and validates the whole DB at commit). Rebuilds are only safe for child tables with no incoming FKs.
- **Indexes:** you can't drop a column an index uses — `DROP INDEX` first. Every column a growing table is filtered or sorted by needs an index; never lead an index with `deleted_at` or a low-cardinality column. Add a scenario to `tests/unit/query-plans.test.ts` for new hot queries (see `doc/architecture.md` → Query plans).
- **Idempotent DDL:** use `IF NOT EXISTS` on `CREATE TABLE` / `CREATE INDEX` so a half-applied run can be retried.
