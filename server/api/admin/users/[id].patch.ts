import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { USER_ROLES, users, type UserRole } from '~/server/utils/db/schema'

const NAME_MAX = 100

// Change a user's role, name or disabled state. Disabled users are blocked from sign-in and from
// every authenticated request (server/utils/auth.ts reads disabled_at each time) but the row is
// kept. Disabling and role changes bump session_version, so their live sessions end now — and
// re-enabling later does not revive sessions that were live when the account was shut off.
export default defineEventHandler(async (event) => {
  const session = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, message: 'Invalid user id' })

  const body = await readBody<{ disabled?: unknown; role?: unknown; name?: unknown } | null>(event)
  const changes: Partial<{ disabledAt: Date | null; role: UserRole; name: string | null }> = {}
  let endSessions = false

  if (body?.disabled !== undefined) {
    if (typeof body.disabled !== 'boolean') throw createError({ statusCode: 422, message: 'disabled must be a boolean' })
    if (id === session.sub && body.disabled) throw createError({ statusCode: 422, message: 'You cannot disable your own account' })
    changes.disabledAt = body.disabled ? new Date() : null
    endSessions ||= body.disabled
  }
  if (body?.role !== undefined) {
    if (!(USER_ROLES as readonly unknown[]).includes(body.role)) {
      throw createError({ statusCode: 422, message: `role must be one of: ${USER_ROLES.join(', ')}` })
    }
    if (id === session.sub && body.role !== 'admin') throw createError({ statusCode: 422, message: 'You cannot remove your own admin role' })
    changes.role = body.role as UserRole
    endSessions = true
  }
  if (body?.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length > NAME_MAX) {
      throw createError({ statusCode: 422, message: `name must be a string of at most ${NAME_MAX} characters` })
    }
    changes.name = body.name.trim() || null
  }
  if (!Object.keys(changes).length) throw createError({ statusCode: 422, message: 'Nothing to change' })

  const db = useDb(event)

  // Demoting or disabling the last active admin would leave nobody able to manage the site.
  if (changes.role === 'user' || changes.disabledAt) {
    const [others] = await db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(and(eq(users.role, 'admin'), ne(users.id, id), isNull(users.disabledAt), isNull(users.deletedAt)))
    if (Number(others?.count ?? 0) === 0) {
      const [target] = await db.select({ role: users.role }).from(users).where(eq(users.id, id)).limit(1)
      if (target?.role === 'admin') throw createError({ statusCode: 422, message: 'This is the last active admin. Make someone else an admin first.' })
    }
  }

  const [updated] = await db
    .update(users)
    .set({ ...changes, ...(endSessions ? { sessionVersion: sql`${users.sessionVersion} + 1` } : {}) })
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .returning({ id: users.id, role: users.role, name: users.name, disabledAt: users.disabledAt })

  if (!updated) throw createError({ statusCode: 404, message: 'User not found' })
  return updated
})
