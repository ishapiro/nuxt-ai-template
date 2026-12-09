import { and, eq, gt, sql } from 'drizzle-orm'
import { errorLogs } from '~/server/utils/db/schema'
import { logErrorToDb } from '~/server/utils/error-log'
import { errorLogFields } from '~/server/utils/db-errors'

// Anyone can provoke a 5xx (a malformed body is enough on a handler that assumes an object),
// and each one used to write a row carrying a stack trace. Past this many rows a minute the
// log says nothing new, so further ones are dropped instead of being stored.
const MAX_API_ERRORS_PER_MINUTE = 30

// Capture unhandled server errors (5xx) from API routes into error_logs so they
// surface in the admin error viewer. Expected client errors (401/404/409/422)
// are deliberately skipped — they are normal control flow, not failures.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('error', async (error, { event }) => {
    if (!event) return

    const statusCode = (error as { statusCode?: number }).statusCode ?? 500
    if (statusCode < 500) return

    try {
      const db = useDb(event)
      const [recent] = await db
        .select({ count: sql<number>`count(*)` })
        .from(errorLogs)
        .where(and(eq(errorLogs.source, 'api'), gt(errorLogs.createdAt, new Date(Date.now() - 60 * 1000))))
      if (Number(recent?.count ?? 0) >= MAX_API_ERRORS_PER_MINUTE) return

      const { message, detail } = errorLogFields(error)
      await logErrorToDb(db, {
        source: 'api',
        statusCode,
        method: event.method,
        // Path only. Query strings carry credentials (OAuth codes on /api/auth/callback, and
        // whatever tokens the app adds later) and they do not belong in a table admins browse.
        path: event.path.split('?')[0],
        message,
        detail,
      })
    } catch (err) {
      // Same best-effort contract as logError: a failure to log must never replace the
      // error being reported.
      console.error('[error-log] Failed to persist error:', err)
    }
  })
})
