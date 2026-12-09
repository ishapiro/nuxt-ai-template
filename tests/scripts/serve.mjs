#!/usr/bin/env node
// Boots the test server: a `wrangler dev` on localhost:8788 with its OWN D1 state directory
// (.wrangler/test-state), so tests never touch the database you use with `npm run dev`.
//
//   npm run test:serve      # migrate the test DB, build, start; leave it running
//   npm run test:api        # then, in another terminal
//   npm run test:e2e
//
// Each session mints a fresh test-login secret and records it in tests/.serve/serve-info.json,
// where the runners read it. Values that must not come from your .dev.vars are pinned with
// --var, which outranks .dev.vars: the app env (so test-login and devCode work), mock email
// (so a test never sends real mail), and the OAuth origin (this port, not 8787).

import { spawn, execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { exitOnHelp } from '../../scripts/lib/cli-help.mjs'
import { SERVE_INFO, TEST_PORT, TEST_STATE } from './test-env.mjs'

exitOnHelp(import.meta.url)

const TEST_SECRET = process.env.TEST_SECRET || randomBytes(24).toString('hex')
const run = (cmd, env = process.env) => execSync(cmd, { stdio: 'inherit', env })

console.log('\n[serve] (1/3) Applying migrations to the test database…')
run('node scripts/db-migrate.mjs', { ...process.env, D1_PERSIST_TO: TEST_STATE })

console.log('\n[serve] (2/3) Building the worker bundle…')
run('npx nuxt build')
try {
  cpSync('.dev.vars', '.output/.dev.vars')
} catch {
  // .dev.vars is optional here — every value the tests depend on is pinned below.
}

mkdirSync('tests/.serve', { recursive: true })
writeFileSync(SERVE_INFO, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), testSecret: TEST_SECRET }, null, 2), { mode: 0o600 })

console.log(`\n[serve] (3/3) Starting wrangler on http://localhost:${TEST_PORT}…`)
// detached: its own process group, so shutdown can kill wrangler AND its workerd children,
// which otherwise keep holding the port.
const child = spawn('npx', [
  'wrangler', 'dev',
  '--port', String(TEST_PORT),
  '--inspector-port', '9230',
  '--local', '--persist-to', TEST_STATE,
  '--var', 'NUXT_APP_ENV:test',
  // Fresh each run, so the suites never depend on (or reveal) your own .dev.vars values.
  '--var', `NUXT_SESSION_SECRET:${randomBytes(32).toString('hex')}`,
  // Not a real client: it only makes the sign-in flow offer Google, which the tests assert.
  '--var', 'NUXT_GOOGLE_CLIENT_ID:test-client-id',
  '--var', 'NUXT_EMAIL_FROM:no-reply@example.test',
  '--var', `NUXT_TEST_LOGIN_SECRET:${TEST_SECRET}`,
  '--var', 'NUXT_EMAIL_MOCK:true',
  '--var', `NUXT_OAUTH_REDIRECT_ORIGIN:http://localhost:${TEST_PORT}`,
], { stdio: 'inherit', detached: true })

let shuttingDown = false
function shutdown(code) {
  if (shuttingDown) return
  shuttingDown = true
  rmSync(SERVE_INFO, { force: true })
  try { process.kill(-child.pid, 'SIGTERM') } catch { /* already gone */ }
  setTimeout(() => process.exit(code), 500)
}

child.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[serve] wrangler exited with code ${code}.`)
    shutdown(code ?? 1)
  }
})

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
process.on('SIGHUP', () => shutdown(0))
