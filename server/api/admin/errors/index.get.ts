import { desc, eq, sql } from 'drizzle-orm'
import { errorLogs } from '~/server/utils/db/schema'
import { parsePaging } from '~/server/utils/paging'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const query = getQuery(event)
  const source = typeof query.source === 'string' && query.source ? query.source : null
  const { page, pageSize, offset } = parsePaging(query, { defaultSize: 25 })

  const db = useDb(event)
  const where = source ? eq(errorLogs.source, source) : undefined

  const [rows, [counted]] = await Promise.all([
    db.select().from(errorLogs).where(where)
      .orderBy(desc(errorLogs.createdAt), desc(errorLogs.id))
      .limit(pageSize).offset(offset),
    db.select({ total: sql<number>`count(*)` }).from(errorLogs).where(where),
  ])

  return { errors: rows, page, pageSize, total: Number(counted?.total ?? 0) }
})
