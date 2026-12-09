import { eq } from 'drizzle-orm'
import { users, type UserRole } from '~/server/utils/db/schema'
import { isUniqueViolation } from '~/server/utils/db-errors'
import { browserNonce, consumeEmailCode } from '~/server/utils/email-verification'
import { findUserByEmail, findUserCredentialByEmail } from '~/server/utils/user-lookup'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { usableEmail } from '~/utils/email-address'
import { textOf } from '~/utils/text-input'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ email?: unknown; code?: unknown } | null>(event)
  const email = usableEmail(body?.email)
  const code = textOf(body?.code).trim()
  if (!email || !code) {
    throw createError({ statusCode: 422, message: 'Email address and code are required' })
  }

  const db = useDb(event)
  const now = new Date()

  // Consumed before any user lookup, so every response to someone who does not hold the
  // code is one of consumeEmailCode's generic failures — this endpoint discloses nothing
  // about which addresses have accounts or what role they hold.
  await consumeEmailCode(db, email, 'login', code, browserNonce(event))

  const existing = await findUserCredentialByEmail(db, email)

  // Drives the set-password step on /login. 'required' is exactly "this call created the
  // account" — a brand-new account is the one that should leave with a password.
  let passwordMode: 'required' | 'offered' | 'none' = 'required'

  let user: { id: number; name: string | null; role: UserRole; sessionVersion: number }
  if (existing) {
    if (existing.deletedAt || existing.disabledAt) throw accountDisabledError()
    assertSignInMethod(event, existing.role, 'email')
    await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, existing.id))
    user = existing
    passwordMode = existing.passwordHash ? 'none' : 'offered'
  } else {
    // google_sub is NOT NULL — the same placeholder the admin "Add user" form writes. The
    // Google callback adopts the row by email if this person later signs in with Google.
    try {
      const [created] = await db
        .insert(users)
        .values({ email, googleSub: `pending:${crypto.randomUUID()}`, role: 'user', createdAt: now, lastLoginAt: now })
        .returning({ id: users.id, name: users.name, role: users.role, sessionVersion: users.sessionVersion })
      if (!created) throw createError({ statusCode: 500, message: 'Failed to create user' })
      user = created
    } catch (err) {
      if (!isUniqueViolation(err)) throw err
      // The same address finished sign-in twice at once and the other request created the row.
      const raced = await findUserByEmail(db, email)
      if (!raced) throw err
      user = raced
      passwordMode = 'offered'
    }
  }

  const { sessionSecret, sessionCookieName, sessionMaxAge } = useRuntimeConfig(event)
  const token = await createSession(
    { sub: user.id, email, name: user.name, role: user.role, ver: user.sessionVersion, method: 'email' },
    sessionSecret,
    sessionMaxAge as number,
  )
  setSessionCookie(event, sessionCookieName, token, sessionMaxAge as number)

  return { ok: true, password: { mode: passwordMode } }
})
