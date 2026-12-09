import { setSetting, SETTING_KEYS } from '~/server/utils/settings'

// Sets (or clears) the "start from today" baseline for the Database Performance page.
// Cloudflare's analytics window always reaches back a fixed 24h/7d/30d, so a query fixed
// mid-window keeps showing as a warning until the window rolls past the fix. Clearing
// writes JSON null rather than deleting the row — settings has no delete helper and the
// GET treats null as unset either way.
export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const body = await readBody<{ clear?: boolean }>(event).catch(() => ({ clear: false }))
  const now = new Date()
  const baselineAt = body?.clear ? null : now.toISOString()

  await setSetting(event, SETTING_KEYS.DB_ANALYTICS_BASELINE, JSON.stringify(baselineAt))

  return { baselineAt }
})
