import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { burnPasswordTime, verifyPassword } from '~/server/utils/password'
import { assertPasswordAttemptsAllowed, pruneSignInLedgers, recordPasswordEvent } from '~/server/utils/password-events'
import { findUserCredentialByEmail } from '~/server/utils/user-lookup'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { usableEmail } from '~/utils/email-address'
import { textOf } from '~/utils/text-input'

// One frozen response for every failure that happens before the password is proven, so an
// attacker cannot tell "no such account" from "wrong password" by status, body, or — via
// burnPasswordTime — response latency.
function genericFailure() {
  return createError({
    statusCode: 401,
    data: { errors: { password: 'That email and password don\'t match.' } },
  })
}

export default defineEventHandler(async (event) => {
  const body = await readBody<{ email?: unknown; password?: unknown } | null>(event)
  const email = usableEmail(body?.email)
  const password = textOf(body?.password)
  if (!email || !password) {
    throw createError({ statusCode: 422, message: 'Email address and password are required' })
  }

  const db = useDb(event)

  // Before any lookup, so guesses at addresses that don't exist are throttled exactly like
  // guesses at ones that do — the 429 must not be an oracle either.
  await assertPasswordAttemptsAllowed(event, db, email)

  const user = await findUserCredentialByEmail(db, email)

  if (!user || !user.passwordHash) {
    await burnPasswordTime()
    await recordPasswordEvent(event, db, { email, kind: 'login_fail', userId: user?.id ?? null })
    throw genericFailure()
  }

  const { ok, rehashed } = await verifyPassword(password, user.passwordHash)
  if (!ok) {
    await recordPasswordEvent(event, db, { email, kind: 'login_fail', userId: user.id })
    throw genericFailure()
  }

  // Only past this line is anything disclosed about the account — and by now the caller has
  // proven the password, so these messages are not an enumeration oracle.
  if (user.deletedAt || user.disabledAt) throw accountDisabledError()
  assertSignInMethod(event, user.role, 'password')

  await db
    .update(users)
    .set({ lastLoginAt: new Date(), ...(rehashed ? { passwordHash: rehashed } : {}) })
    .where(eq(users.id, user.id))

  await recordPasswordEvent(event, db, { email, kind: 'login_ok', userId: user.id })

  const { sessionSecret, sessionCookieName, sessionMaxAge } = useRuntimeConfig(event)
  const token = await createSession(
    { sub: user.id, email: user.email, name: user.name, role: user.role, ver: user.sessionVersion, method: 'password' },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)

  // After the cookie is set, never before: housekeeping must not be able to fail a sign-in the
  // caller has already earned. Not event.waitUntil — that work can be dropped in production.
  await pruneSignInLedgers(event)

  return { ok: true }
})
