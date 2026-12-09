import { drizzle } from 'drizzle-orm/d1'
import { eq } from 'drizzle-orm'
import { retryTransient, withTransientRetry } from '~/server/utils/db/transient-retry'
import * as schema from '~/server/utils/db/schema'

const lost = (): Error => new Error('D1_ERROR: Network connection lost.')
const NO_WAIT = [0, 0]

interface FakeStatement {
  sql: string
  params: unknown[]
  bind(...values: unknown[]): FakeStatement
  all(): Promise<{ results: unknown[] }>
  raw(): Promise<unknown[][]>
  first(): Promise<unknown>
  run(): Promise<{ success: boolean }>
}

function fakeD1(failures: Array<Error | null>): { client: { prepare(sql: string): FakeStatement; batch(s: unknown[]): Promise<unknown[]> }; calls: string[]; batched: unknown[][] } {
  const calls: string[] = []
  const batched: unknown[][] = []
  const attempt = (sql: string): void => {
    calls.push(sql)
    const failure = failures.shift()
    if (failure) throw failure
  }
  const statement = (sql: string, params: unknown[] = []): FakeStatement => ({
    sql,
    params,
    bind: (...values) => statement(sql, values),
    all: async () => { attempt(sql); return { results: [{ key: 'db_table_scan', value: '{}', updated_at: 1 }] } },
    raw: async () => { attempt(sql); return [['db_table_scan', '{}', 1]] },
    first: async () => { attempt(sql); return { key: 'db_table_scan' } },
    run: async () => { attempt(sql); return { success: true } },
  })
  return {
    client: {
      prepare: (sql) => statement(sql),
      batch: async (statements) => { batched.push(statements); return statements.map(() => ({ results: [] })) },
    },
    calls,
    batched,
  }
}

describe('retryTransient', () => {
  it('retries a dropped connection and returns the result', async () => {
    let n = 0
    const result = await retryTransient(async () => { if (n++ === 0) throw lost(); return 'ok' }, NO_WAIT)
    expect(result).toBe('ok')
    expect(n).toBe(2)
  })

  it('does not retry an error that is not transient', async () => {
    let n = 0
    await expect(retryTransient(async () => { n++; throw new Error('no such column: x') }, NO_WAIT)).rejects.toThrow('no such column')
    expect(n).toBe(1)
  })

  it('gives up after the last delay', async () => {
    let n = 0
    await expect(retryTransient(async () => { n++; throw lost() }, NO_WAIT)).rejects.toThrow('Network connection lost')
    expect(n).toBe(3)
  })
})

describe('withTransientRetry', () => {
  it('retries a Drizzle select through the wrapper', async () => {
    const { client, calls } = fakeD1([lost()])
    const db = drizzle(withTransientRetry(client, NO_WAIT) as never, { schema })
    const rows = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, 'db_table_scan')).limit(1)
    expect(rows[0]?.key).toBe('db_table_scan')
    expect(calls).toHaveLength(2)
  })

  it('never retries a write, which may have committed', async () => {
    const { client, calls } = fakeD1([lost()])
    const wrapped = withTransientRetry(client, NO_WAIT)
    await expect(wrapped.prepare('insert into app_settings values (?)').bind('1').run()).rejects.toThrow('Network connection lost')
    expect(calls).toHaveLength(1)
  })

  it('hands batch the real statements', async () => {
    const { client, batched } = fakeD1([])
    const wrapped = withTransientRetry(client, NO_WAIT)
    const read = wrapped.prepare('select 1').bind()
    const write = wrapped.prepare('update x set y = 1')
    await wrapped.batch([read, write])
    const [sent] = batched
    expect((sent![0] as FakeStatement).sql).toBe('select 1')
    expect(Object.keys(sent![0] as object)).toContain('params')
    expect(sent![1]).toBe(write)
  })
})
