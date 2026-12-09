import { eq, lt, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { emailVerifications, passwordEvents, type PasswordEventKind } from '~/server/utils/db/schema'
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

// Counts one sign-in attempt against the address and the caller's IP, or throws 429 when either
// has failed too often lately. Returns the attempt's row id for settlePasswordAttempt.
//
// The attempt is written as a failure BEFORE the password is checked, in one conditional INSERT.
// Counting first and recording the failure afterwards would let a burst of parallel guesses all
// read the same count and pass together.
//
// Deliberately a sliding window with NO durable lockout: a lockout keyed on an email
// address is a free denial-of-service against anyone whose address is known. Failures are
// counted only since that address's last success, so signing in correctly clears the
// counter without needing a delete. The emailed-code path stays open the whole time, so a
// throttled user is slowed down, never locked out.
//
// Raw SQL binds values as given, so timestamps are converted to the Unix seconds the column holds.
export async function reservePasswordAttempt(event: H3Event, db: Db, email: string, userId: number | null): Promise<number> {
  const address = email.trim().toLowerCase()
  const ip = getClientIp(event)
  const now = Math.floor(Date.now() / 1000)
  const since = now - WINDOW_MS / 1000

  const inserted = await db.all<{ id: number }>(sql`
    insert into password_events (email, kind, user_id, ip_address, created_at)
    select ${address}, 'login_fail', ${userId}, ${ip}, ${now}
    where (
        select count(*) from password_events
        where email = ${address} and kind = 'login_fail'
          and created_at > max(${since}, coalesce((select max(created_at) from password_events where email = ${address} and kind = 'login_ok'), 0))
      ) < ${MAX_FAILS_PER_EMAIL}
      and (${ip} is null or (
        select count(*) from password_events
        where ip_address = ${ip} and kind = 'login_fail' and created_at > ${since}
      ) < ${MAX_FAILS_PER_IP})
    returning id`)

  const id = inserted[0]?.id
  if (id === undefined) {
    throw createError({
      statusCode: 429,
      message: 'Too many sign-in attempts. Please wait a few minutes, or use the emailed code instead.',
    })
  }
  return id
}

// The password was right. 'login_ok' turns the reserved failure into the success that resets the
// address's counter; 'discard' removes it (a correct current password that was not a sign-in).
// A wrong password needs no call: the reservation already stands as the failure.
export async function settlePasswordAttempt(db: Db, attemptId: number, outcome: 'login_ok' | 'discard'): Promise<void> {
  if (outcome === 'discard') await db.delete(passwordEvents).where(eq(passwordEvents.id, attemptId))
  else await db.update(passwordEvents).set({ kind: 'login_ok' }).where(eq(passwordEvents.id, attemptId))
}

// The login form has to tell the caller whether an address has a password, which means it
// also tells them the address exists. That is accepted for the sake of the flow, but it
// makes bulk enumeration cheap — so cap how many addresses one IP may test. The ceiling is
// far above any real person's sign-in attempts and far below a useful list walk.
//
// Recorded for every call, whatever the outcome, and refused in the same statement when the IP
// is over its limit, so parallel lookups cannot slip past together.
//
// The limit is a no-op under `wrangler dev`, where getClientIp() sees only loopback and
// returns null; the same is true of every other per-IP limit in this codebase.
export async function recordProbe(event: H3Event, db: Db, email: string, userId: number | null): Promise<void> {
  const ip = getClientIp(event)
  const now = Math.floor(Date.now() / 1000)
  const inserted = await db.all<{ id: number }>(sql`
    insert into password_events (email, kind, user_id, ip_address, created_at)
    select ${email.trim().toLowerCase()}, 'probe', ${userId}, ${ip}, ${now}
    where ${ip} is null or (
      select count(*) from password_events
      where ip_address = ${ip} and kind = 'probe' and created_at > ${now - WINDOW_MS / 1000}
    ) < ${MAX_PROBES_PER_IP}
    returning id`)

  if (!inserted.length) {
    throw createError({ statusCode: 429, message: 'Too many sign-in attempts. Please try again later.' })
  }
}

// Opportunistic housekeeping for the two sign-in ledgers (this one and email_verifications).
// Both are append-only and hold email and IP addresses, so without this they grow forever.
// Called on about 1 in 100 sign-in requests, after the response is decided.
//
// lt(), NOT sql`... < ${cutoff}`: a raw template binds the JS Date verbatim and D1 rejects the
// statement. Only the operator helpers apply the column's mode:'timestamp' codec.
//
// Never throws: housekeeping must not cost the caller a sign-in they have already earned.
export async function pruneSignInLedgers(event: H3Event): Promise<void> {
  if (Math.random() >= PRUNE_CHANCE) return
  try {
    const db = useDb(event)
    const cutoff = new Date(Date.now() - PRUNE_AFTER_MS)
    await db.delete(passwordEvents).where(lt(passwordEvents.createdAt, cutoff))
    await db.delete(emailVerifications).where(lt(emailVerifications.createdAt, cutoff))
  } catch (err: unknown) {
    console.warn('[sign-in ledgers] prune failed', err instanceof Error ? err.message : err)
  }
}
