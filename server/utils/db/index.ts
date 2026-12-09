import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1'
import type { H3Event } from 'h3'
import * as schema from './schema'
import { withTransientRetry } from './transient-retry'

type DrizzleClient = Parameters<typeof drizzle>[0]

// Named from Drizzle's class rather than inferred from useDb: the per-event memo below holds a Db,
// and a type inferred through it would reference itself.
export type Db = DrizzleD1Database<typeof schema> & { $client: DrizzleClient }

export function useDb(event: H3Event): Db {
  const existing = event.context.db as Db | undefined
  if (existing) return existing
  const d1 = event.context.cloudflare?.env?.app_db as DrizzleClient | undefined
  if (!d1) {
    throw new Error('D1 binding app_db not available — check wrangler.toml [[d1_databases]] binding')
  }
  const db = drizzle(withTransientRetry(d1), { schema }) as Db
  event.context.db = db
  return db
}
