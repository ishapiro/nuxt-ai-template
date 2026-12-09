import type Database from 'better-sqlite3'
import { analyze, buildPlanDb, explain, fakeEvent, installNitroGlobals, type CapturedQuery, type PlanDb } from './support/query-plan'
import { exemptQuery } from '~/server/utils/db-deliberate-scans'

// The query-plan guard (CLAUDE.md → "Every query change is checked against the query plan"). The
// hot read paths run for real against every migration and production-shaped rows, and every
// statement they send must seek an index, in both planner states: without stats (a fresh DB) and
// with ANALYZE stats (production). A failure names the statement and its plan. Fix the query or
// the index (db-migration skill); accept a scan only when it is the answer itself. A new hot
// query gets a scenario here. QUERY_PLAN_PRINT=1 prints every plan.
//
// Why bother on a small app: D1 bills by rows read, and Miniflare's tiny local tables hide scans
// completely — a missing index shows up first as a bill, then as latency.

jest.mock('jose', () => ({}))
jest.mock('~/server/utils/db', () => (jest.requireActual('./support/query-plan') as typeof import('./support/query-plan')).planDbModule())

const ADMIN_SESSION = { sub: 1, role: 'admin', email: 'admin@example.com' }

type Handler = (event: unknown) => Promise<unknown>

async function callApi(file: string, path: string, params: Record<string, string> = {}): Promise<void> {
  const handler = (await import(`~/server/api/${file}`)).default as Handler
  await handler(fakeEvent(path, params))
}

interface Scenario {
  name: string
  run: (p: PlanDb) => Promise<unknown>
  // Indexes the scenario must seek. A plan that drifts onto another index still "uses an index",
  // which is how 0279's outage and 0302's near miss looked; naming the intended one catches it.
  uses: string[]
}

const SCENARIOS: Scenario[] = [
  { name: 'admin user list, newest first', run: () => callApi('admin/users/index.get', '/api/admin/users'), uses: ['users_created_idx'] },
  { name: 'admin user list, by last sign-in', run: () => callApi('admin/users/index.get', '/api/admin/users?sort=lastLogin'), uses: ['users_last_login_idx'] },
  { name: 'admin user list, name search', run: () => callApi('admin/users/index.get', '/api/admin/users?q=person'), uses: [] },
  { name: 'admin user detail', run: () => callApi('admin/users/[id].get', '/api/admin/users/42', { id: '42' }), uses: ['password_events_user_idx', 'error_logs_user_created_idx'] },
  { name: 'admin error log', run: () => callApi('admin/errors/index.get', '/api/admin/errors'), uses: ['error_logs_created_idx'] },
  { name: 'admin error log, one source', run: () => callApi('admin/errors/index.get', '/api/admin/errors?source=email'), uses: ['error_logs_source_created_idx'] },
  {
    name: 'last-admin guard on demote, disable and delete',
    run: async (p) => {
      const { and, eq } = await import('drizzle-orm')
      const { users } = await import('~/server/utils/db/schema')
      const { notLastActiveAdmin } = await import('~/server/utils/last-admin')
      await p.db.update(users).set({ disabledAt: new Date() }).where(and(eq(users.id, 42), notLastActiveAdmin(42)))
    },
    uses: ['users_admin_idx'],
  },
  {
    name: 'sign-in lookup by email',
    run: async (p) => (await import('~/server/utils/user-lookup')).findUserCredentialByEmail(p.db, 'user42@example.com'),
    uses: ['users_email_unique'],
  },
  {
    name: 'password attempt limits',
    run: async (p) => {
      const { reservePasswordAttempt, recordProbe } = await import('~/server/utils/password-events')
      const event = fakeEvent('/api/auth/password/login') as never
      await reservePasswordAttempt(event, p.db, 'user42@example.com', 42).catch(() => {})
      await recordProbe(event, p.db, 'user42@example.com', 42).catch(() => {})
    },
    uses: ['password_events_email_idx', 'password_events_ip_idx'],
  },
  {
    name: 'email code request limits',
    run: async () => {
      // The browser already holds a nonce cookie, so no cookie needs setting. The send that
      // follows the insert has no mail binding here and fails; only the insert is under test.
      const event = fakeEvent('/api/auth/email/request')
      event.node.req.headers.cookie = `app_code=${'0'.repeat(32)}`
      await (await import('~/server/utils/email-verification')).requestEmailCode(event as never, 'user42@example.com', 'login').catch(() => {})
    },
    uses: ['email_verifications_email_idx', 'email_verifications_ip_idx', 'email_verifications_created_idx'],
  },
  {
    name: 'email code check',
    run: async (p) => (await import('~/server/utils/email-verification')).consumeEmailCode(p.db, 'user42@example.com', 'login', 'ABCDEF', 'nonce42').catch(() => {}),
    uses: ['email_verifications_email_idx'],
  },
]

// Indexes built for one job. Any other scenario landing on one is a hijack. A new special-purpose
// index goes here.
const OWNED_INDEXES: Record<string, string[]> = {
  error_logs_user_created_idx: ['admin user detail'],
}

// Full reads this guard accepts. Each is scoped to its scenario, and one that no longer matches
// anything fails the last test, so a fix must remove its entry.
interface AcceptedRead { scenario: string; pattern: RegExp; reason: string }

const PAGER_TOTAL = 'The pager total: an exact count of every matching row reads every matching row, and it must share the list\'s WHERE or it describes a different set than the rows. Admin-only, once per page view. Drop the total (or cap it) if this table ever grows large enough to matter.'

const ACCEPTED_FULL_READS: AcceptedRead[] = [
  ...['admin user list, newest first', 'admin user list, by last sign-in'].map((scenario) => ({
    scenario,
    pattern: /^select count\(\*\) from "users" where "users"\."deleted_at" is null$/,
    reason: PAGER_TOTAL,
  })),
  {
    scenario: 'admin user list, name search',
    pattern: /^select count\(\*\) from "users" where \("users"\."deleted_at" is null and \("users"\."email" like \? escape/,
    reason: `${PAGER_TOTAL} A contains match also has nothing to seek, so the row query reads the same rows.`,
  },
  {
    scenario: 'admin error log',
    pattern: /^select count\(\*\) from "error_logs"$/,
    reason: `${PAGER_TOTAL} The log is cleared after triage and capped at 30 API rows a minute.`,
  },
]

const acceptedUsed = new Set<AcceptedRead>()

const SORT_STEP = /USE TEMP B-TREE FOR (ORDER BY|RIGHT PART OF ORDER BY)/

function largeTables(sqlite: Database.Database): Set<string> {
  const tables = sqlite.prepare("select name from sqlite_schema where type = 'table' and name not like 'sqlite_%'").all() as { name: string }[]
  return new Set(tables.map((t) => t.name).filter((name) => {
    const row = sqlite.prepare(`select count(*) as n from (select 1 from "${name}" limit 1000)`).get() as { n: number }
    return row.n >= 1000
  }))
}

// A full read of a table that grows with use. Walking a whole index counts unless a LIMIT stops it
// early, which needs the index to deliver the ORDER BY with no sort step in between.
function fullReads(plan: string[], sql: string, large: Set<string>): string[] {
  const limited = /\blimit\b/i.test(sql) && !plan.some((line) => SORT_STEP.test(line))
  return plan.filter((line) => {
    const scan = /^SCAN (\w+)(?: AS \w+)?(?: USING (?:COVERING )?INDEX (\w+))?/.exec(line)
    // An FTS MATCH reads its own index; the planner still words it SCAN … VIRTUAL TABLE.
    if (!scan || line.includes('VIRTUAL TABLE') || !large.has(scan[1]!)) return false
    return scan[2] === undefined || !limited
  })
}

interface Finding { statement: string; plan: string[]; reads: string[] }

function check(p: PlanDb, scenario: string, queries: CapturedQuery[], large: Set<string>): { findings: Finding[]; indexes: Set<string> } {
  const findings: Finding[] = []
  const indexes = new Set<string>()
  for (const query of queries) {
    const plan = explain(p.sqlite, query)
    for (const line of plan) {
      for (const m of line.matchAll(/USING (?:COVERING )?INDEX (\w+)/g)) indexes.add(m[1]!)
    }
    if (process.env.QUERY_PLAN_PRINT) console.log(`${query.sql}\n  ${plan.join('\n  ')}`)
    const reads = fullReads(plan, query.sql, large)
    if (!reads.length || exemptQuery(query.sql)) continue
    const accepted = ACCEPTED_FULL_READS.find((a) => a.scenario === scenario && a.pattern.test(query.sql))
    if (accepted) acceptedUsed.add(accepted)
    else findings.push({ statement: query.sql, plan, reads })
  }
  return { findings, indexes }
}

let p: PlanDb
let large: Set<string>

beforeAll(async () => {
  p = buildPlanDb()
  large = largeTables(p.sqlite)
  installNitroGlobals({
    useRuntimeConfig: () => ({ public: {} }),
    getOptionalSession: async () => ADMIN_SESSION,
    requireSession: async () => ADMIN_SESSION,
    requireAdmin: async () => ADMIN_SESSION,
  })
})

describe.each([
  ['without planner stats (a fresh database)', false],
  ['with ANALYZE stats (production)', true],
])('query plans %s', (_label, withStats) => {
  beforeAll(() => {
    if (withStats) analyze(p.sqlite)
  })

  it.each(SCENARIOS.map((s) => [s.name, s] as const))('%s seeks an index', async (_name, scenario) => {
    p.captured.length = 0
    await scenario.run(p)
    expect(p.captured.length).toBeGreaterThan(0)
    const { findings, indexes } = check(p, scenario.name, [...p.captured], large)
    expect(findings).toEqual([])
    expect(scenario.uses.filter((name) => !indexes.has(name))).toEqual([])
    expect([...indexes].filter((name) => OWNED_INDEXES[name] && !OWNED_INDEXES[name]!.includes(scenario.name))).toEqual([])
  })
})

describe('accepted full reads', () => {
  it('each still matches a statement (remove an entry once its scan is fixed)', () => {
    expect(ACCEPTED_FULL_READS.filter((a) => !acceptedUsed.has(a)).map((a) => a.scenario)).toEqual([])
  })
})
