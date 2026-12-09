import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as h3 from 'h3'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import * as schema from '~/server/utils/db/schema'
import type { Db } from '~/server/utils/db'

// Query-plan guard support (tests/unit/query-plans.test.ts, CLAUDE.md → "Every query change is
// checked against the query plan"). The real query code runs against an in-memory SQLite built
// from every migration and filled with rows shaped like production; each statement it sends is
// captured and EXPLAINed. Handlers run too: Nitro's auto-imports are rebuilt from server/utils
// and h3 as lazy globals, the way the generated .nuxt/types/nitro-imports.d.ts declares them.
//
// When you add a table that grows with use, seed it in seedProductionShape() at a realistic size,
// or the planner will happily scan it and the guard will never notice.

const ROOT = join(__dirname, '../../..')

export interface CapturedQuery { sql: string; params: unknown[] }
export interface PlanDb { sqlite: Database.Database; db: Db; captured: CapturedQuery[] }

// What useDb returns while a plan test runs; the test mocks ~/server/utils/db to read it, since
// some utils import it directly rather than through the auto-import.
export const activePlanDb: { current: Db | null } = { current: null }

export function planDbModule(): Record<string, unknown> {
  const actual = jest.requireActual('~/server/utils/db') as Record<string, unknown>
  const current = (): Db => {
    if (!activePlanDb.current) throw new Error('No plan DB is active')
    return activePlanDb.current
  }
  return { ...actual, useDb: current }
}

export function buildPlanDb(): PlanDb {
  const sqlite = new Database(':memory:')
  sqlite.exec('create table __drizzle_migrations (id integer primary key, hash text not null, created_at numeric)')
  const dir = join(ROOT, 'drizzle/migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(join(dir, file), 'utf8').replaceAll('--> statement-breakpoint', ''))
  }
  // Rebuild migrations switch foreign keys back on; the seed has no users or parents to point at.
  sqlite.pragma('foreign_keys = off')
  seedProductionShape(sqlite)
  const captured: CapturedQuery[] = []
  const db = drizzle(sqlite, { schema, logger: { logQuery: (sql, params) => { captured.push({ sql, params }) } } }) as unknown as Db
  ;(db as unknown as { batch: (qs: Promise<unknown>[]) => Promise<unknown[]> }).batch = (qs) => Promise.all(qs)
  activePlanDb.current = db
  return { sqlite, db, captured }
}

// Deterministic, so a plan never flips between runs.
function rng(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

export const SEED_COUNTS = { users: 5_000, emailVerifications: 8_000, passwordEvents: 20_000, errorLogs: 5_000 }

function insertRows(sqlite: Database.Database, table: string, rows: Record<string, unknown>[]): void {
  const cols = Object.keys(rows[0]!)
  const stmt = sqlite.prepare(`insert into ${table} (${cols.join(', ')}) values (${cols.map((c) => `@${c}`).join(', ')})`)
  sqlite.transaction(() => { for (const row of rows) stmt.run(row) })()
}

// Spread over ~90 days so a recent window is a minority of each table, as it is in production.
function seedProductionShape(sqlite: Database.Database): void {
  const r = rng(20261209)
  const now = 1_796_000_000
  const span = 90 * 86_400
  const at = (i: number, n: number): number => now - Math.floor((i / n) * span)
  insertRows(sqlite, 'users', Array.from({ length: SEED_COUNTS.users }, (_, i) => ({
    email: `user${i}@example.com`,
    name: `Person ${i}`,
    google_sub: r() < 0.6 ? `sub-${i}` : `pending:${i}`,
    role: i % 500 === 0 ? 'admin' : 'user',
    created_at: at(i, SEED_COUNTS.users),
    last_login_at: r() < 0.8 ? at(i, SEED_COUNTS.users) + 3600 : null,
    deleted_at: i % 50 === 0 ? now : null,
    disabled_at: i % 97 === 0 ? now : null,
  })))
  insertRows(sqlite, 'email_verifications', Array.from({ length: SEED_COUNTS.emailVerifications }, (_, i) => ({
    email: `user${i % SEED_COUNTS.users}@example.com`,
    purpose: 'login',
    code_hash: `hash${i}`,
    browser_nonce: `nonce${i % SEED_COUNTS.users}`,
    ip_address: `10.0.${i % 250}.1`,
    attempts: 0,
    expires_at: at(i, SEED_COUNTS.emailVerifications) + 900,
    created_at: at(i, SEED_COUNTS.emailVerifications),
  })))
  insertRows(sqlite, 'password_events', Array.from({ length: SEED_COUNTS.passwordEvents }, (_, i) => ({
    email: `user${i % SEED_COUNTS.users}@example.com`,
    kind: pick(r, ['login_ok', 'login_fail', 'probe']),
    user_id: 1 + (i % SEED_COUNTS.users),
    ip_address: `10.1.${i % 250}.1`,
    created_at: at(i, SEED_COUNTS.passwordEvents),
  })))
  insertRows(sqlite, 'error_logs', Array.from({ length: SEED_COUNTS.errorLogs }, (_, i) => ({
    source: r() < 0.8 ? 'api' : 'email',
    path: '/api/example',
    status_code: 500,
    message: `Failure ${i}`,
    user_id: r() < 0.3 ? 1 + (i % SEED_COUNTS.users) : null,
    created_at: at(i, SEED_COUNTS.errorLogs),
  })))
}

function pick<T>(r: () => number, items: readonly T[]): T {
  return items[Math.floor(r() * items.length)]!
}

export function analyze(sqlite: Database.Database): void {
  sqlite.exec('analyze')
}

export function dropStats(sqlite: Database.Database): void {
  sqlite.exec('delete from sqlite_stat1')
  // The planner caches stats per schema; a fresh analyze of nothing reloads them.
  sqlite.exec('analyze sqlite_schema')
}

function bindable(value: unknown): unknown {
  if (value instanceof Date) return Math.floor(value.getTime() / 1000)
  if (typeof value === 'boolean') return value ? 1 : 0
  return value
}

export function explain(sqlite: Database.Database, query: CapturedQuery): string[] {
  const rows = sqlite.prepare(`explain query plan ${query.sql}`).all(...query.params.map(bindable)) as { detail: string }[]
  return rows.map((row) => row.detail)
}

// --- Nitro auto-imports -------------------------------------------------------------------------

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return name.endsWith('.ts') && !name.endsWith('.d.ts') ? [path] : []
  })
}

const EXPORT_RE = /^export (?:async )?(?:function\*? |const |let |class )([A-Za-z_$][\w$]*)/gm

// name -> module path, as Nitro's scan of server/utils would register it.
function autoImportMap(): Map<string, string> {
  const map = new Map<string, string>()
  for (const file of sourceFiles(join(ROOT, 'server/utils'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(EXPORT_RE)) {
      if (!map.has(match[1]!)) map.set(match[1]!, `~/${relative(ROOT, file).replace(/\.ts$/, '').replace(/\/index$/, '')}`)
    }
  }
  return map
}

export interface NitroOverrides { [name: string]: unknown }

const installed = new Set<string>()

// Every auto-import becomes a lazy getter on globalThis, so a handler only loads the modules it
// touches. Overrides replace the request-bound ones (the database, runtime config, auth).
export function installNitroGlobals(overrides: NitroOverrides): void {
  const g = globalThis as Record<string, unknown>
  for (const [name, path] of autoImportMap()) {
    if (name in overrides || installed.has(name)) continue
    installed.add(name)
    Object.defineProperty(g, name, {
      configurable: true,
      // require, not requireActual or import, so the test's jest.mock()s apply to globals and the
      // getter stays synchronous, as an auto-import is.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      get: () => (require(path) as Record<string, unknown>)[name],
    })
  }
  for (const [name, value] of Object.entries(h3)) {
    if (!(name in overrides) && !(name in g)) g[name] = value
  }
  for (const [name, value] of Object.entries(overrides)) {
    Object.defineProperty(g, name, { configurable: true, writable: true, value })
  }
}

export interface FakeEvent { path: string; method: string; node: { req: { headers: Record<string, string>; url: string; method: string }; res: Record<string, unknown> }; context: Record<string, unknown>; headers: Headers }

export function fakeEvent(path: string, params: Record<string, string> = {}): FakeEvent {
  return {
    path,
    method: 'GET',
    node: { req: { headers: { host: 'localhost', 'cf-connecting-ip': '10.9.9.9' }, url: path, method: 'GET' }, res: { setHeader: () => {}, getHeader: () => undefined } },
    context: { params },
    headers: new Headers({ host: 'localhost', 'cf-connecting-ip': '10.9.9.9' }),
  }
}
