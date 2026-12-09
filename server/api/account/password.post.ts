import { eq, sql } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { hashPassword, verifyPassword } from '~/server/utils/password'
import { recordPasswordEvent, reservePasswordAttempt, settlePasswordAttempt } from '~/server/utils/password-events'
import { requireSession } from '~/server/utils/auth'
import { createSession, setSessionCookie, signedInRecently } from '~/server/utils/session'
import { PASSWORD_MESSAGES, validatePasswordPair } from '~/utils/password-policy'
import { textOf } from '~/utils/text-input'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const body = await readBody<{ currentPassword?: unknown; password?: unknown; confirmPassword?: unknown } | null>(event)
  const password = textOf(body?.password)

  const db = useDb(event)
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1)
  if (!user) throw createError({ statusCode: 404, message: 'Account not found' })

  const email = user.email

  // Someone who just proved they own the mailbox (an emailed code, minutes ago) may replace a
  // forgotten password without the old one — the same proof that would let them sign in anyway.
  const recovering = session.method === 'email' && signedInRecently(session)

  if (user.passwordHash && !recovering) {
    // Otherwise required whenever one exists: an unattended browser or a stolen cookie must
    // not convert straight into permanent ownership of the account.
    const current = textOf(body?.currentPassword)
    if (!current) {
      throw createError({ statusCode: 422, data: { errors: { currentPassword: PASSWORD_MESSAGES.currentRequired } } })
    }
    // Counted like a sign-in attempt, so a stolen cookie can't be used to guess without limit.
    const attemptId = await reservePasswordAttempt(event, db, email, user.id)
    const { ok } = await verifyPassword(current, user.passwordHash)
    if (ok) await settlePasswordAttempt(db, attemptId, 'discard')
    else {
      throw createError({ statusCode: 422, data: { errors: { currentPassword: PASSWORD_MESSAGES.currentWrong } } })
    }
  } else if (!user.passwordHash && !signedInRecently(session)) {
    throw createError({
      statusCode: 422,
      data: { errors: { password: 'Please sign in again, then set your password.' } },
    })
  }

  const errors = validatePasswordPair(password, textOf(body?.confirmPassword), { email })
  if (Object.keys(errors).length) throw createError({ statusCode: 422, data: { errors } })

  // A credential write that matches no row must never report success — the user would be
  // told their password changed while they can still only sign in with the old one.
  const [updated] = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), sessionVersion: sql`${users.sessionVersion} + 1` })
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
