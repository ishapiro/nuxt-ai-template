import { and, desc, eq, gt, lt, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { passwordEvents, type PasswordEventKind } from '~/server/utils/db/schema'
import { useDb, type Db } from '~/server/utils/db'
import { getClientIp } from '~/server/utils/request-ip'

// The password_events ledger: every sign-in attempt and every password change. It is the
// attempt limiter and the audit trail at once, because they are the same rows.

const WINDOW_MS = 15 * 60 * 1000
const MAX_FAILS_PER_EMAIL = 10
const MAX_FAILS_PER_IP = 30
const MAX_PROBES_PER_IP = 60
const PRUNE_AFTER_MS = 90 * 24 * 60 * 60 * 1000
const PRUNE_CHANCE = 0.01

export async function recordPasswordEvent(
  event: H3Event,
  db: Db,
  entry: { email: string; kind: PasswordEventKind; userId?: number | null; actorUserId?: number | null },
): Promise<void> {
  await db.insert(passwordEvents).values({
    email: entry.email.trim().toLowerCase(),
    kind: entry.kind,
    userId: entry.userId ?? null,
    actorUserId: entry.actorUserId ?? null,
    ipAddress: getClientIp(event),
    createdAt: new Date(),
  })
}

// Throws 429 when either the address or the caller's IP has failed too often lately.
//
// Deliberately a sliding window with NO durable lockout: a lockout keyed on an email
// address is a free denial-of-service against anyone whose address is known. Failures are
// counted only since that address's last success, so signing in correctly clears the
// counter without needing a delete. The emailed-code path stays open the whole time, so a
// throttled user is slowed down, never locked out.
export async function assertPasswordAttemptsAllowed(event: H3Event, db: Db, email: string): Promise<void> {
  const address = email.trim().toLowerCase()
  const since = new Date(Date.now() - WINDOW_MS)
  const ip = getClientIp(event)

  const [lastOk] = await db
    .select({ createdAt: passwordEvents.createdAt })
    .from(passwordEvents)
    .where(and(eq(passwordEvents.email, address), eq(passwordEvents.kind, 'login_ok')))
    .orderBy(desc(passwordEvents.createdAt))
    .limit(1)

  const emailSince = lastOk && lastOk.createdAt > since ? lastOk.createdAt : since

  const [emailFails] = await db
    .select({ count: sql<number>`count(*)` })
    .from(passwordEvents)
    .where(and(
      eq(passwordEvents.email, address),
      eq(passwordEvents.kind, 'login_fail'),
      gt(passwordEvents.createdAt, emailSince),
    ))

  if (Number(emailFails?.count ?? 0) >= MAX_FAILS_PER_EMAIL) {
    throw createError({
      statusCode: 429,
      message: 'Too many sign-in attempts. Please wait a few minutes, or use the emailed code instead.',
    })
  }

  if (ip) {
    const [ipFails] = await db
      .select({ count: sql<number>`count(*)` })
      .from(passwordEvents)
      .where(and(
        eq(passwordEvents.ipAddress, ip),
        eq(passwordEvents.kind, 'login_fail'),
        gt(passwordEvents.createdAt, since),
      ))
    if (Number(ipFails?.count ?? 0) >= MAX_FAILS_PER_IP) {
      throw createError({ statusCode: 429, message: 'Too many sign-in attempts. Please try again later.' })
    }
  }
}

// The login form has to tell the caller whether an address has a password, which means it
// also tells them the address exists. That is accepted for the sake of the flow, but it
// makes bulk enumeration cheap — so cap how many addresses one IP may test. The ceiling is
// far above any real person's sign-in attempts and far below a useful list walk.
//
// Note this is a no-op under `wrangler dev`, where getClientIp() sees only loopback and
// returns null; the same is true of every other per-IP limit in this codebase.
export async function assertProbesAllowed(event: H3Event, db: Db): Promise<void> {
  const ip = getClientIp(event)
  if (!ip) return

  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(passwordEvents)
    .where(and(
      eq(passwordEvents.ipAddress, ip),
      eq(passwordEvents.kind, 'probe'),
      gt(passwordEvents.createdAt, new Date(Date.now() - WINDOW_MS)),
    ))

  if (Number(row?.count ?? 0) >= MAX_PROBES_PER_IP) {
    throw createError({ statusCode: 429, message: 'Too many sign-in attempts. Please try again later.' })
  }
}

// The delete itself, split out from the sampling gate below so it is reachable from a test —
// a 1%-probability branch is otherwise untestable, which is exactly how the bug below shipped.
//
// lt(), NOT sql`... < ${cutoff}`: a raw template binds the JS Date verbatim and D1 rejects the
// statement ("Failed query: delete from password_events ... params: Sun May 24 2026 ..."). Only
// the operator helpers and .values() apply the column's mode:'timestamp' codec that turns a
// Date into the Unix seconds the column actually stores. Same shape as prunePageViews in
// server/utils/analytics-rollup.ts.
export async function prunePasswordEventsOlderThan(db: Db): Promise<void> {
  const cutoff = new Date(Date.now() - PRUNE_AFTER_MS)
  await db.delete(passwordEvents).where(lt(passwordEvents.createdAt, cutoff))
}

// Opportunistic housekeeping — the ledger is append-only, so without this it grows forever.
//
// Never throws. This runs on the sign-in path, so a failure here must not cost the caller a
// session they have already earned; the row budget can wait for the next attempt. It used to
// throw, and took roughly 1% of all successful logins down with it — a 500 returned after the
// password had been accepted and login_ok recorded, but before the cookie was set.
export async function prunePasswordEvents(event: H3Event): Promise<void> {
  if (Math.random() >= PRUNE_CHANCE) return
  try {
    await prunePasswordEventsOlderThan(useDb(event))
  } catch (err: unknown) {
    console.warn('[password-events] prune failed', err instanceof Error ? err.message : err)
  }
}
