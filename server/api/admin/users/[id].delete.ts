import { and, eq, isNull, sql } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { lastAdminOrNotFound, notLastActiveAdmin } from '~/server/utils/last-admin'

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
  const [deleted] = await db
    .update(users)
    .set({ deletedAt: new Date(), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(and(eq(users.id, id), isNull(users.deletedAt), notLastActiveAdmin(id)))
    .returning({ id: users.id })

  if (!deleted) throw await lastAdminOrNotFound(db, id)
  return { id: deleted.id, deleted: true }
})
