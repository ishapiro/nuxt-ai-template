import { readFileSync } from 'node:fs'

// The TypeScript side of tests/scripts/test-env.mjs, for the files Jest and Playwright load (they
// can't import that .mjs, and Playwright's ESM loader refuses a bare JSON import). Both read
// tests/scripts/test-env.json; runners start from the repository root.
interface TestEnv {
  port: number
  serveInfo: string
  testState: string
  seedUsers: Record<'admin' | 'user', { email: string; name: string; role: 'admin' | 'user' }>
}

const ENV = JSON.parse(readFileSync('tests/scripts/test-env.json', 'utf8')) as TestEnv

export const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${ENV.port}`
export const SEED_USERS = ENV.seedUsers

export function readTestSecret(): string {
  if (process.env.TEST_SECRET) return process.env.TEST_SECRET
  try {
    return (JSON.parse(readFileSync(ENV.serveInfo, 'utf8')) as { testSecret?: string }).testSecret ?? ''
  } catch {
    return ''
  }
}
