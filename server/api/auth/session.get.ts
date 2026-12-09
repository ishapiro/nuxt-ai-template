import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'

// The signed-in user for the client (nav, middleware), or null. getOptionalSession already
// re-checked the account row (disabled, deleted, session version, admin sign-in method) and
// renewed an ageing cookie.
export default defineEventHandler(async (event) => {
  const session = await getOptionalSession(event)
  if (!session) return { user: null }

  const [row] = await useDb(event)
    .select({ name: users.name, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1)

  return {
    user: {
      id: session.sub,
      email: session.email,
      name: row?.name ?? session.name,
      role: session.role,
      // Whether a password is set, never the hash itself.
      hasPassword: !!row?.passwordHash,
    },
  }
})
