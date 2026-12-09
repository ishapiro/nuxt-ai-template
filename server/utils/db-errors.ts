// Imported rather than auto-imported so this stays unit-testable outside a Nitro context.
import { createError, type H3Error } from 'h3'

// D1 surfaces a SQLite constraint violation only as text on the Error (and sometimes only on
// its `cause`) — "D1_ERROR: UNIQUE constraint failed: ..." — with no structured code, so the
// message is the only thing to match on. Drizzle wraps a failed query in its own error and keeps
// the D1 message further down the chain, so a single level of `cause` is not enough: an
// unwrapped read shows only "Failed query: insert into…" and never the constraint name.
export function errorText(err: unknown): string {
  const parts: string[] = []
  let current: unknown = err
  for (let depth = 0; depth < 5 && current; depth++) {
    const e = current as { message?: unknown; cause?: unknown }
    if (typeof e.message === 'string') parts.push(e.message)
    current = e.cause
  }
  if (!parts.length) return String(err)
  return parts.join(' ')
}

// The fields an unhandled 5xx is logged with. Drizzle's "Failed query: <sql> params: …" says
// only WHAT failed; the reason ("D1_ERROR: Network connection lost", "no such column") is on the
// cause chain, and H3 adds one more wrapper repeating the same message. Logging just the top
// error's stack threw the reason away, leaving a row nobody could diagnose. The cause goes first
// in both fields because `message` and `detail` are truncated (1000 / 4000 chars) and the SQL
// text alone can fill them.
// A route that re-throws can say what it was asked under `data.context`; the message alone often
// leaves a failure undiagnosable.
function errorContext(err: unknown): Record<string, unknown> | undefined {
  const context = (err as { data?: { context?: unknown } } | null)?.data?.context
  return context && typeof context === 'object' && !Array.isArray(context) ? context as Record<string, unknown> : undefined
}

export function errorLogFields(err: unknown): { message: string, detail: { name?: string, cause?: string, stack?: string, context?: Record<string, unknown> } } {
  const messages: string[] = []
  let current: unknown = err
  for (let depth = 0; depth < 5 && current; depth++) {
    const e = current as { message?: unknown, cause?: unknown }
    if (typeof e.message === 'string' && e.message && !messages.includes(e.message)) messages.push(e.message)
    current = e.cause
  }
  const top = messages[0] || 'Unknown server error'
  const cause = messages.slice(1).reverse().join(' ← ') || undefined
  const e = err as { name?: unknown, stack?: unknown }
  return {
    message: cause ? `${cause} — ${top}` : top,
    detail: {
      name: typeof e?.name === 'string' ? e.name : undefined,
      cause,
      stack: typeof e?.stack === 'string' ? e.stack : undefined,
      context: errorContext(err),
    },
  }
}

export function isUniqueViolation(err: unknown): boolean {
  return errorText(err).includes('UNIQUE') || String(err).includes('UNIQUE')
}

/**
 * Run a write that mints a random unique value, re-minting on a unique-index collision. The
 * last attempt's error propagates; any other error propagates at once.
 */
export async function retryOnUniqueViolation<T>(attempts: number, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      if (attempt >= attempts || !isUniqueViolation(err)) throw err
    }
  }
}

export type DbWriteAction = 'create' | 'update' | 'delete' | 'save'

export interface DbWriteErrorOptions {
  entity: string            // human-readable subject, e.g. 'user', 'setting'
  action?: DbWriteAction
  source?: string           // console tag; defaults to the entity
}

// Turns a D1 constraint failure
// into something the person who triggered it can act on, and keeps raw SQL text out of the
// response — the full error still reaches error_logs via the Nitro error hook.
export function dbWriteError(err: unknown, opts: DbWriteErrorOptions): H3Error {
  const { entity, action = 'save', source = entity } = opts
  const text = errorText(err)

  if (/UNIQUE constraint failed/i.test(text)) {
    return createError({
      statusCode: 409,
      message: `Another ${entity} already uses one of these values. Change the duplicated field and try again.`,
    })
  }
  if (/FOREIGN KEY constraint failed/i.test(text)) {
    return createError({
      statusCode: 422,
      message: `This ${entity} points at a record that no longer exists. Reload the page and try again.`,
    })
  }
  const notNull = /NOT NULL constraint failed: \w+\.(\w+)/i.exec(text)
  if (notNull) {
    return createError({ statusCode: 422, message: `${notNull[1]} is required — fill it in and try again.` })
  }
  if (/CHECK constraint failed|datatype mismatch/i.test(text)) {
    return createError({
      statusCode: 422,
      message: `One of the ${entity} values is not in a form the database accepts. Check your entries and try again.`,
    })
  }

  console.error(`[${source}] ${action} write failed`, err)
  return createError({
    statusCode: 500,
    message: `The ${entity} could not be saved because of a database error. Please try again, and contact support if it keeps happening.`,
  })
}

// Cloudflare documents these D1 failures as transient and safe to retry. A write that fails with
// one may still have committed, so a caller retrying a non-idempotent write must first check
// whether its row landed.
// D1 also refuses queries while an export (npm run db:backup:remote) runs.
const TRANSIENT_D1 = /Network connection lost|storage caused object to be reset|reset because its code was updated|D1 DB is overloaded|Internal error in D1 DB storage|Currently processing a long-running export/i

export function isTransientD1Error(err: unknown): boolean {
  return TRANSIENT_D1.test(errorText(err))
}
