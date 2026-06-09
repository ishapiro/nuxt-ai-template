import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { getSessionCookie, verifySession } from '~/server/utils/session'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const { sessionSecret, sessionCookieName } = config

  if (!sessionSecret) return { user: null }

  const token = getSessionCookie(event, sessionCookieName)
  if (!token) return { user: null }

  const payload = await verifySession(token, sessionSecret)
  if (!payload) return { user: null }

  const db = useDb(event)
  const [userRow] = await db
    .select({ role: users.role, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1)

  if (!userRow || userRow.deletedAt) return { user: null }

  return {
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: userRow.role,
    },
  }
})
