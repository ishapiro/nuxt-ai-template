import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { useDb, type Db } from '~/server/utils/db'
import { appSettings } from '~/server/utils/db/schema'

// Every key the app reads or writes, so a typo is a compile error rather than a silently empty
// setting. Values are JSON text; each reader parses and validates its own value and falls back
// to a default when the row is missing or malformed.
//
// Read straight from D1 on every call, with no in-isolate cache: Workers run many isolates, and
// a cached copy in one of them outlives a write made through another. Add a cache only for a
// key read on hot paths, and then only one that stores values, never promises (a rejected
// promise would be served to every later caller).
export const SETTING_KEYS = {
  // JSON TableScan — cached per-table row counts for the Database Performance page. Written by
  // the "Scan tables" button and read back on page load. Cached because the scan runs COUNT(*)
  // on every table, which D1 bills as a read of every row — it must never run on a GET.
  // See server/utils/db-introspection.ts.
  DB_TABLE_SCAN: 'db_table_scan',
  // JSON AnalyticsBaseline — the moment the Database page's counters were last reset, so the
  // page can show "since baseline" figures. Written by POST /api/admin/database/baseline.
  DB_ANALYTICS_BASELINE: 'db_analytics_baseline',
} as const

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS]

export async function readSettingValue(db: Db, key: SettingKey): Promise<string | null> {
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1)
  return row?.value ?? null
}

export function getSetting(event: H3Event, key: SettingKey): Promise<string | null> {
  return readSettingValue(useDb(event), key)
}

export async function setSettingDb(db: Db, key: SettingKey, value: string): Promise<void> {
  const now = new Date()
  await db
    .insert(appSettings)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: now } })
}

export function setSetting(event: H3Event, key: SettingKey, value: string): Promise<void> {
  return setSettingDb(useDb(event), key, value)
}
