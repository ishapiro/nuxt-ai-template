import { useDb } from '~/server/utils/db'
import { describeSchema, parseTableScan, scanTableRows } from '~/server/utils/db-introspection'
import { getSetting, setSetting, SETTING_KEYS } from '~/server/utils/settings'

// A scan COUNT(*)s every table, which D1 bills as a read of every row. This debounce
// stops a double-click or an over-eager refresh from paying for it twice.
const MIN_RESCAN_MS = 5 * 60 * 1000

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const body = await readBody<{ force?: boolean }>(event).catch(() => ({ force: false }))
  const db = useDb(event)

  const cached = parseTableScan(await getSetting(event, SETTING_KEYS.DB_TABLE_SCAN))
  if (!body?.force && cached && Date.now() - new Date(cached.scannedAt).getTime() < MIN_RESCAN_MS) {
    return { ...cached, cached: true }
  }

  const schema = await describeSchema(db)
  const scan = await scanTableRows(db, schema)
  await setSetting(event, SETTING_KEYS.DB_TABLE_SCAN, JSON.stringify(scan))

  return { ...scan, cached: false }
})
