import { errorText, isTransientD1Error } from '../db-errors'

// D1 drops a query now and then with "Network connection lost" and similar errors that
// Cloudflare documents as safe to retry. Only reads are retried here: a write that fails that way
// may still have committed, so retrying it could apply it twice. A batch goes through untouched
// for the same reason, and because workerd brand-checks the statements it is given, the real
// statement is handed back to it.

interface StatementLike {
  bind(...values: unknown[]): StatementLike
  all(...args: unknown[]): Promise<unknown>
  raw(...args: unknown[]): Promise<unknown>
  first(...args: unknown[]): Promise<unknown>
  run(...args: unknown[]): Promise<unknown>
}

interface ClientLike {
  prepare(sql: string): StatementLike
  batch(statements: unknown[]): Promise<unknown>
}

export const READ_RETRY_DELAYS_MS: readonly number[] = [100, 300]

const READ_SQL = /^\s*(select|with)\b/i

const wrapped = new WeakMap<object, StatementLike>()

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

// Also for a write the caller knows is idempotent, such as an upsert of the same values.
export async function retryTransient<T>(op: () => Promise<T>, delays: readonly number[] = READ_RETRY_DELAYS_MS): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await op()
    } catch (err) {
      const delay = delays[attempt]
      if (delay === undefined || !isTransientD1Error(err)) throw err
      console.warn(`[d1] transient failure, retry ${attempt + 1}/${delays.length}: ${errorText(err)}`)
      await sleep(delay)
    }
  }
}

function wrapReadStatement(real: StatementLike, delays: readonly number[]): StatementLike {
  const statement: StatementLike = {
    bind: (...values) => wrapReadStatement(real.bind(...values), delays),
    all: (...args) => retryTransient(() => real.all(...args), delays),
    raw: (...args) => retryTransient(() => real.raw(...args), delays),
    first: (...args) => retryTransient(() => real.first(...args), delays),
    run: (...args) => real.run(...args),
  }
  wrapped.set(statement, real)
  return statement
}

export function withTransientRetry<C>(client: C, delays: readonly number[] = READ_RETRY_DELAYS_MS): C {
  const target = client as unknown as ClientLike
  return new Proxy(target, {
    get(obj, prop) {
      if (prop === 'prepare') {
        return (sql: string) => {
          const real = obj.prepare(sql)
          return READ_SQL.test(sql) ? wrapReadStatement(real, delays) : real
        }
      }
      if (prop === 'batch') {
        return (statements: unknown[]) => obj.batch(statements.map((s) => (s && typeof s === 'object' && wrapped.get(s)) || s))
      }
      const value: unknown = Reflect.get(obj, prop)
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(obj) : value
    },
  }) as unknown as C
}
