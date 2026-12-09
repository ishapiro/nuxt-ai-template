import { eq, sql } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { hashPassword, verifyPassword } from '~/server/utils/password'
import { recordPasswordEvent } from '~/server/utils/password-events'
import { requireSession } from '~/server/utils/auth'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { PASSWORD_MESSAGES, validatePasswordPair } from '~/utils/password-policy'

// How fresh a session must be to set a FIRST password without proving an existing one.
// Without this, a cookie stolen weeks ago could mint a permanent credential on an account
// that has none; 15 minutes covers the just-signed-in-by-code case this exists for.
const FIRST_PASSWORD_MAX_SESSION_AGE_MS = 15 * 60 * 1000

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const body = await readBody<{ currentPassword?: string; password?: string; confirmPassword?: string }>(event)

  const db = useDb(event)
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1)
  if (!user) throw createError({ statusCode: 404, message: 'Account not found' })

  const email = user.email

  if (user.passwordHash) {
    // Required whenever one exists: otherwise an unattended browser or a stolen cookie
    // converts straight into permanent ownership of the account.
    const current = body?.currentPassword ?? ''
    if (!current) {
      throw createError({ statusCode: 422, data: { errors: { currentPassword: PASSWORD_MESSAGES.currentRequired } } })
    }
    const { ok } = await verifyPassword(current, user.passwordHash)
    if (!ok) {
      await recordPasswordEvent(event, db, { email, kind: 'login_fail', userId: user.id })
      throw createError({ statusCode: 422, data: { errors: { currentPassword: PASSWORD_MESSAGES.currentWrong } } })
    }
  } else {
    const issuedAtMs = (session.signedInAt ?? session.iat ?? 0) * 1000
    if (Date.now() - issuedAtMs > FIRST_PASSWORD_MAX_SESSION_AGE_MS) {
      throw createError({
        statusCode: 422,
        data: { errors: { password: 'Please sign in again, then set your password.' } },
      })
    }
  }

  const errors = validatePasswordPair(body?.password ?? '', body?.confirmPassword ?? '', { email })
  if (Object.keys(errors).length) throw createError({ statusCode: 422, data: { errors } })

  // A credential write that matches no row must never report success — the user would be
  // told their password changed while they can still only sign in with the old one.
  const [updated] = await db
    .update(users)
    .set({ passwordHash: await hashPassword(body!.password!), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, user.id))
    .returning({ id: users.id, sessionVersion: users.sessionVersion })

  if (!updated) {
    throw createError({
      statusCode: 404,
      message: 'Your account could not be found, so the password was not changed. Sign out, sign back in, and try again.',
    })
  }

  await recordPasswordEvent(event, db, {
    email,
    kind: user.passwordHash ? 'change_self' : 'set',
    userId: user.id,
  })

  // The version bump above signed this account out everywhere, this device included. Re-mint
  // this device's cookie at the new version so only the OTHER sessions end.
  const { sessionSecret, sessionCookieName, sessionMaxAge } = useRuntimeConfig(event)
  const token = await createSession(
    { sub: user.id, email, name: user.name, role: user.role, ver: updated.sessionVersion, method: session.method },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)

  return { ok: true }
})
