export default defineEventHandler(async (event) => {
  try {
    const d1 = event.context.cloudflare?.env?.app_db
    if (!d1) return { ok: false }
    await d1.prepare('SELECT 1').first()
    return { ok: true }
  } catch (e) {
    console.error('[health] DB check failed:', e)
    return { ok: false }
  }
})
