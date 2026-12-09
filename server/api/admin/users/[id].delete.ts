import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'

// Soft delete: set deleted_at so the user is hidden and can't sign back in (server/utils/auth.ts,
// every sign-in route). The row is kept so the email stays claimed and the person can't simply
// sign up again; restoring is a matter of clearing deleted_at.
export default defineEventHandler(async (event) => {
  const session = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, message: 'Invalid user id' })

  if (id === session.sub) {
    throw createError({ statusCode: 422, message: 'You cannot delete your own account' })
  }

  const db = useDb(event)
  const [others] = await db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .where(and(eq(users.role, 'admin'), ne(users.id, id), isNull(users.disabledAt), isNull(users.deletedAt)))
  if (Number(others?.count ?? 0) === 0) {
    const [target] = await db.select({ role: users.role }).from(users).where(eq(users.id, id)).limit(1)
    if (target?.role === 'admin') throw createError({ statusCode: 422, message: 'This is the last active admin. Make someone else an admin first.' })
  }

  const [deleted] = await db
    .update(users)
    .set({ deletedAt: new Date(), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .returning({ id: users.id })

  if (!deleted) throw createError({ statusCode: 404, message: 'User not found' })
  return { id: deleted.id, deleted: true }
})
