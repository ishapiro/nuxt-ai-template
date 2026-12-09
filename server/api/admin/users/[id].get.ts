import { desc, eq } from 'drizzle-orm'
import { errorLogs, passwordEvents, users } from '~/server/utils/db/schema'

const RECENT_LIMIT = 20

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, message: 'Invalid user id' })

  const db = useDb(event)
  // passwordHash is never selected: only whether one exists.
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      googleLinked: users.googleSub,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      disabledAt: users.disabledAt,
      deletedAt: users.deletedAt,
      hasPassword: users.passwordHash,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1)
  if (!user) throw createError({ statusCode: 404, message: 'User not found' })

  const [passwordActivity, recentErrors] = await Promise.all([
    db
      .select({ id: passwordEvents.id, kind: passwordEvents.kind, actorUserId: passwordEvents.actorUserId, createdAt: passwordEvents.createdAt })
      .from(passwordEvents)
      .where(eq(passwordEvents.userId, id))
      .orderBy(desc(passwordEvents.id))
      .limit(RECENT_LIMIT),
    db
      .select({ id: errorLogs.id, source: errorLogs.source, path: errorLogs.path, statusCode: errorLogs.statusCode, message: errorLogs.message, createdAt: errorLogs.createdAt })
      .from(errorLogs)
      .where(eq(errorLogs.userId, id))
      .orderBy(desc(errorLogs.createdAt), desc(errorLogs.id))
      .limit(RECENT_LIMIT),
  ])

  return {
    user: {
      ...user,
      googleLinked: !user.googleLinked.startsWith('pending:'),
      hasPassword: !!user.hasPassword,
    },
    passwordActivity,
    recentErrors,
  }
})
