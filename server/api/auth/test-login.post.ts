import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { createSession, setSessionCookie } from '~/server/utils/session'
import { isLocalEnv } from '~/utils/app-env'

// This endpoint ONLY activates in the test and local development environments, and only
// when NUXT_TEST_LOGIN_SECRET is configured. It mints a real session for an existing user (by
// id or email) so Jest/Playwright can authenticate without Google OAuth.
// The environment check is not redundant with the secret: a secret set on a deployed Worker by
// mistake must not be enough to sign in as an admin.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)

  if (!config.testLoginSecret || !isLocalEnv(config.appEnv)) {
    throw createError({ statusCode: 404, message: 'Not found' })
  }

  const body = await readBody<{ testSecret?: string; userId?: number; email?: string } | null>(event)

  if (!body?.testSecret || body.testSecret !== config.testLoginSecret) {
    throw createError({ statusCode: 401, message: 'Unauthorized' })
  }

  const where = typeof body.userId === 'number'
    ? eq(users.id, body.userId)
    : typeof body.email === 'string' ? eq(users.email, body.email.trim().toLowerCase()) : null
  if (!where) {
    throw createError({ statusCode: 400, message: 'userId or email required' })
  }

  const db = useDb(event)
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, sessionVersion: users.sessionVersion, disabledAt: users.disabledAt, deletedAt: users.deletedAt })
    .from(users)
    .where(where)
    .limit(1)

  if (!user) {
    throw createError({ statusCode: 404, message: 'Test user not found' })
  }
  // Same refusal as the real sign-in routes, so a test of a disabled account sees what a person would.
  if (user.deletedAt || user.disabledAt) {
    throw createError({ statusCode: 403, message: 'This account is disabled' })
  }

  const token = await createSession(
    { sub: user.id, email: user.email, name: user.name, role: user.role, ver: user.sessionVersion, method: 'test' },
    config.sessionSecret,
    config.sessionMaxAge,
  )
  setSessionCookie(event, config.sessionCookieName, token, config.sessionMaxAge)

  return { ok: true, userId: user.id }
})
