#!/usr/bin/env node
// A mutex over the shared test server and its D1 database.
//
// WHY: `npm run test:api` (Jest) and `npm run test:e2e` (Playwright) both point at the same
// localhost:8788 server and the same local D1 instance, and both seed it in global setup. Run
// two at once — even by accident — and they interfere with each other mid-flight, producing
// failures that look like real regressions.
//
// The lock makes that collision a loud, immediate refusal instead of a corrupted run.
//
//   npm run test:unlock   # clear the lock by hand (a stale one clears itself)

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { exitOnHelp } from '../../scripts/lib/cli-help.mjs'

exitOnHelp(import.meta.url)

const LOCK_FILE = 'tests/.serve/run-lock.json'

// Longer than the slowest full run with room to spare, so a lock is only ever considered stale
// when the owning process is genuinely gone or wedged. Raise it if your suite outgrows it.
const STALE_MS = 30 * 60 * 1000

function readLock() {
  try {
    return JSON.parse(readFileSync(LOCK_FILE, 'utf8'))
  } catch {
    return null
  }
}

function processAlive(pid) {
  if (!Number.isInteger(pid)) return false
  try {
    // Signal 0 tests for existence without touching the process.
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM means it exists but belongs to another user — still alive.
    return e.code === 'EPERM'
  }
}

export function acquire(runner) {
  const existing = readLock()

  if (existing) {
    const ageMs = Date.now() - new Date(existing.startedAt).getTime()
    const alive = processAlive(existing.pid)

    if (alive && ageMs < STALE_MS) {
      const mins = Math.round(ageMs / 60000)
      throw new Error(
        `\n[run-lock] Another test run already owns the test server and database.\n` +
        `  Runner:  ${existing.runner} (pid ${existing.pid}, started ${mins} min ago)\n` +
        `  Lock:    ${LOCK_FILE}\n\n` +
        `  Jest and Playwright share one server and one D1 database — running both at once\n` +
        `  reseeds the database underneath whichever started first and produces failures that\n` +
        `  look like real regressions. Wait for that run to finish, then retry.\n\n` +
        `  If that run is definitely dead:  npm run test:unlock\n`,
      )
    }

    console.log(
      `[run-lock] Clearing a stale lock from ${existing.runner} (pid ${existing.pid}, ` +
      `${alive ? 'still running but older than 30 min' : 'process is gone'}).`,
    )
  }

  mkdirSync(dirname(LOCK_FILE), { recursive: true })
  writeFileSync(LOCK_FILE, JSON.stringify({ runner, pid: process.pid, startedAt: new Date().toISOString() }, null, 2))
}

export function release(runner) {
  const existing = readLock()
  if (!existing) return
  // Only drop our own lock — never one a different run has since taken.
  if (existing.pid !== process.pid) {
    console.warn(`[run-lock] Not releasing: lock is held by ${existing.runner} (pid ${existing.pid}), not this ${runner} run.`)
    return
  }
  rmSync(LOCK_FILE, { force: true })
}

// `node tests/scripts/run-lock.mjs --clear` backs npm run test:unlock.
if (process.argv[1]?.endsWith('run-lock.mjs') && process.argv.includes('--clear')) {
  if (existsSync(LOCK_FILE)) {
    const existing = readLock()
    rmSync(LOCK_FILE, { force: true })
    console.log(`[run-lock] Cleared lock held by ${existing?.runner ?? 'unknown'} (pid ${existing?.pid ?? '?'}).`)
  } else {
    console.log('[run-lock] No lock held.')
  }
}
