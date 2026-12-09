import type { H3Event } from 'h3'
import { useDb, type Db } from '~/server/utils/db'
import { errorLogs } from '~/server/utils/db/schema'
import { errorLogFields } from '~/server/utils/db-errors'

export interface LogErrorInput {
  source: string            // e.g. 'api', 'email'
  message: string
  statusCode?: number
  method?: string
  path?: string
  userId?: number
  detail?: unknown          // serialized to JSON
  error?: unknown           // the caught value; its cause chain is appended (see errorLogRow)
}

// A best-effort hook (e.g. waitUntil) fails outside the request, so the Nitro error plugin never
// sees it and the hook's own `err.message` is all that lands. For a Drizzle error that is the SQL
// text alone — the reason ("no such column", "Network connection lost") sits on `cause` — so a
// row would read "Failed query: insert into …" and say nothing. Pass the caught value as `error`
// and the chain is unwrapped the same way the request path does it.
export function errorLogRow(input: LogErrorInput): { message: string; detail: string | null } {
  if (input.error === undefined) {
    return { message: input.message.slice(0, 1000), detail: input.detail !== undefined ? JSON.stringify(input.detail).slice(0, 4000) : null }
  }
  const fields = errorLogFields(input.error)
  const base = input.detail !== undefined && input.detail !== null && typeof input.detail === 'object' && !Array.isArray(input.detail)
    ? input.detail as Record<string, unknown>
    : input.detail !== undefined ? { detail: input.detail } : {}
  const detail = { ...base, ...(fields.detail.name && fields.detail.name !== 'Error' ? { name: fields.detail.name } : {}), ...(fields.detail.cause ? { cause: fields.detail.cause } : {}) }
  return {
    message: `${input.message}: ${fields.message}`.slice(0, 1000),
    detail: Object.keys(detail).length ? JSON.stringify(detail).slice(0, 4000) : null,
  }
}

// Persist a failure to the error_logs table. This must never throw — logging an
// error is best-effort and must not break the request (or error handler) that
// triggered it. On its own failure it falls back to the console.
//
// Takes a Db rather than an H3Event so code that already holds a client (the error plugin)
// doesn't resolve a second one.
export async function logErrorToDb(db: Db, input: LogErrorInput): Promise<void> {
  try {
    const row = errorLogRow(input)
    await db.insert(errorLogs).values({
      source: input.source,
      message: row.message,
      statusCode: input.statusCode ?? null,
      method: input.method ?? null,
      path: input.path ?? null,
      userId: input.userId ?? null,
      detail: row.detail,
      createdAt: new Date(),
    })
  } catch (err) {
    console.error('[error-log] Failed to persist error:', err, '\noriginal:', input)
  }
}

export async function logError(event: H3Event, input: LogErrorInput): Promise<void> {
  try {
    await logErrorToDb(useDb(event), input)
  } catch (err) {
    // useDb throws when the D1 binding is missing — same best-effort contract as above.
    console.error('[error-log] Failed to resolve db:', err, '\noriginal:', input)
  }
}
