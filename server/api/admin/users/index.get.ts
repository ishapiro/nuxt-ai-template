import { and, asc, desc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { USER_ROLES, users, type UserRole } from '~/server/utils/db/schema'
import { parsePaging } from '~/server/utils/paging'
import { likeContains } from '~/server/utils/sql-like'

// Each sort column has an index (server/utils/db/schema.ts); the id tie-breaker keeps paging
// stable when two rows share a timestamp.
const SORT_COLUMNS = {
  joined: users.createdAt,
  lastLogin: users.lastLoginAt,
} as const
type SortKey = keyof typeof SORT_COLUMNS

const DEFAULT_DIR: Record<SortKey, 'asc' | 'desc'> = {
  joined: 'desc',
  lastLogin: 'desc',
}

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const db = useDb(event)
  const query = getQuery(event)
  const { page, pageSize, offset } = parsePaging(query, { defaultSize: 25, maxSize: 100 })
  const sort: SortKey = typeof query.sort === 'string' && Object.hasOwn(SORT_COLUMNS, query.sort) ? (query.sort as SortKey) : 'joined'
  const dir: 'asc' | 'desc' = query.dir === 'asc' || query.dir === 'desc' ? query.dir : DEFAULT_DIR[sort]

  const role = typeof query.role === 'string' && (USER_ROLES as readonly string[]).includes(query.role)
    ? (query.role as UserRole)
    : null
  const status = query.status === 'active' || query.status === 'disabled' ? query.status : null
  const search = (typeof query.q === 'string' ? query.q : '').trim()

  const conditions: SQL[] = [isNull(users.deletedAt)]
  if (role) conditions.push(eq(users.role, role))
  if (status === 'active') conditions.push(isNull(users.disabledAt))
  if (status === 'disabled') conditions.push(isNotNull(users.disabledAt))
  if (search) conditions.push(or(likeContains(users.email, search), likeContains(users.name, search)) as SQL)
  const where = and(...conditions)

  // The count shares the row query's WHERE, so the pager never reports rows the list can't show.
  const [countRow] = await db.select({ count: sql<number>`count(*)` }).from(users).where(where)
  const total = Number(countRow?.count ?? 0)

  const orderBy: SQL = dir === 'asc' ? asc(SORT_COLUMNS[sort]) : desc(SORT_COLUMNS[sort])

  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      disabledAt: users.disabledAt,
    })
    .from(users)
    .where(where)
    .orderBy(orderBy, desc(users.id))
    .limit(pageSize)
    .offset(offset)

  return { users: rows, page, pageSize, total, sort, dir, q: search, role, status }
})
