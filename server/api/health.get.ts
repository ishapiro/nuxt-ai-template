import { sql } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  try {
    await useDb(event).run(sql`select 1`)
    return { ok: true }
  } catch (e) {
    console.error('[health] DB check failed:', e)
    // 503, so a status-based uptime monitor sees the outage.
    setResponseStatus(event, 503)
    return { ok: false }
  }
})
