import { sql } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  try {
    await useDb(event).run(sql`select 1`)
    return { ok: true }
  } catch (e) {
    console.error('[health] DB check failed:', e)
    return { ok: false }
  }
})
