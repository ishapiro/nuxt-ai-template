import { sql, type SQL } from 'drizzle-orm'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'

// D1 caps bound parameters at 100 per statement, so inArray() over a result set's ids throws
// "too many SQL variables" once the set outgrows the cap — and local Miniflare does not enforce
// it, so it fails only in production. json_each binds the whole list as ONE parameter however
// long it is.
export function inIdList(column: SQLiteColumn, ids: readonly number[]): SQL {
  return sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`
}

export function inTextList(column: SQLiteColumn, values: readonly string[]): SQL {
  return sql`${column} in (select value from json_each(${JSON.stringify(values)}))`
}
