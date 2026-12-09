// What the test runners (Jest API tests, Playwright) share about the test server started by
// `npm run test:serve`: its URL, the per-session test-login secret, and a readiness probe.

import { readFileSync } from 'node:fs'

// The values live in test-env.json so the TypeScript test files (which Jest loads as CommonJS and
// so cannot import this .mjs) read the same ones: tests/helpers/api.ts.
const ENV = JSON.parse(readFileSync(new URL('./test-env.json', import.meta.url), 'utf8'))

export const TEST_PORT = ENV.port
export const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${TEST_PORT}`
export const SERVE_INFO = ENV.serveInfo
export const TEST_STATE = ENV.testState

// The accounts tests/scripts/seed.mjs creates. `.test` addresses are never treated as
// Google-hosted (server/utils/email-domain.ts), so they take the code/password path.
export const SEED_USERS = ENV.seedUsers

// serve.mjs mints a new NUXT_TEST_LOGIN_SECRET for every session and records it here, so the
// secret that opens /api/auth/test-login is never written down in the repository.
export function readTestSecret() {
  if (process.env.TEST_SECRET) return process.env.TEST_SECRET
  try {
    return JSON.parse(readFileSync(SERVE_INFO, 'utf8')).testSecret ?? ''
  } catch {
    return ''
  }
}

export async function waitForServer(timeoutMs, label) {
  const deadline = Date.now() + timeoutMs
  let attempt = 0
  let lastError = ''
  while (Date.now() < deadline) {
    attempt++
    try {
      const res = await fetch(`${BASE_URL}/api/health`)
      if (res.ok) return { ok: true, attempt, lastError }
      lastError = `HTTP ${res.status}`
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
    if (attempt === 1) console.log(`[${label}] Waiting for ${BASE_URL} …`)
    await new Promise((r) => setTimeout(r, 1000))
  }
  return { ok: false, attempt, lastError }
}
