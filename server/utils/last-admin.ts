import { and, eq, isNull, sql, type SQL } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import type { Db } from '~/server/utils/db'

// WHERE condition for an UPDATE that takes admin rights away from user `id` (demote, disable,
// delete): true unless that user is an admin and no other active admin exists. Part of the
// UPDATE itself, so concurrent removals can't each see the other as "the remaining admin".
// Literal identifiers in the subquery: Drizzle strips the qualifiers from interpolated columns.
export function notLastActiveAdmin(id: number): SQL {
  return sql`(${users.role} <> 'admin' or exists (
    select 1 from users other
    where other.role = 'admin' and other.id <> ${id}
      and other.disabled_at is null and other.deleted_at is null
  ))`
}

// Why an UPDATE guarded by notLastActiveAdmin matched no row.
export async function lastAdminOrNotFound(db: Db, id: number) {
  const [target] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1)
  return target
    ? createError({ statusCode: 422, message: 'This is the last active admin. Make someone else an admin first.' })
    : createError({ statusCode: 404, message: 'User not found' })
}
