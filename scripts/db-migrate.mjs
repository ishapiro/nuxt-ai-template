#!/usr/bin/env node

// Idempotent migrations runner for D1 (local or remote).
// - Runs each migration file exactly once, tracked in __drizzle_migrations.
// - Performance: loads all applied hashes in one wrangler call at startup.
//
// Usage:
//   npm run db:migrate             # apply to local D1
//   npm run db:migrate:remote      # apply to production D1
//   npm run db:migrate:check       # read-only: exit 2 if production has pending migrations,
//                                  # 0 if none, 1 if the check itself could not be completed
//
// Environment:
//   DB_NAME        D1 database name (default: database_name in wrangler.toml)
//   WRANGLER_ENV   passes --env to wrangler
//   D1_PERSIST_TO  local only: a separate local state dir (the test database uses this)
//   MIGRATIONS_DIR apply migrations from another directory
//
// To add a new migration:
//   1. Create drizzle/migrations/NNNN_Short_Description.sql (the next number in sequence)
//   2. Write your DDL, then add the tracking INSERT at the end:
//      INSERT INTO __drizzle_migrations (hash, created_at)
//      SELECT 'NNNN_Short_Description', (unixepoch() * 1000)
//      WHERE NOT EXISTS (SELECT 1 FROM __drizzle_migrations WHERE hash = 'NNNN_Short_Description');
//   3. Run: npm run db:migrate   (production: the user runs npm run db:migrate:remote)
// Full rules: .claude/skills/db-migration/SKILL.md

import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnHelp } from './lib/cli-help.mjs'
import { databaseName } from './lib/db-name.mjs'

exitOnHelp(import.meta.url)

const __dirname = dirname(fileURLToPath(import.meta.url))

const DATABASE_NAME = databaseName()
const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR || join(__dirname, '..', 'drizzle', 'migrations')
const BASELINE = '0001_Initial_Database_Creation.sql'

const argv = process.argv.slice(2)
const isRemote = argv.includes('--remote')
const checkOnly = argv.includes('--check')
const locationFlag = isRemote ? '--remote' : '--local'
const locationLabel = isRemote ? 'remote' : 'local'
const envFlags = [
  ...(process.env.WRANGLER_ENV ? ['--env', process.env.WRANGLER_ENV] : []),
  ...(!isRemote && process.env.D1_PERSIST_TO ? ['--persist-to', process.env.D1_PERSIST_TO] : []),
]

// wrangler can prefix stdout with a notice (an npx install line, an update banner), so
// parse from the first structural character instead of the whole buffer.
function parseWranglerJson(text) {
  const start = text.search(/[[{]/)
  if (start === -1) return null
  try {
    return JSON.parse(text.slice(start))
  } catch {
    return null
  }
}

// wrangler reports failures as a JSON `error` object on stdout (both a missing table and
// a network fault land here), so flatten it into one readable line for classification.
function wranglerErrorText(err) {
  const stdout = String(err?.stdout ?? '')
  const stderr = String(err?.stderr ?? '')
  // Parse stdout on its own — appending stderr would put wrangler's banner after the
  // closing brace and make the whole thing unparseable.
  const parsed = parseWranglerJson(stdout)
  const error = (Array.isArray(parsed) ? parsed[0] : parsed)?.error
  if (error) {
    const notes = Array.isArray(error.notes) ? error.notes.map((n) => n?.text).filter(Boolean) : []
    return [error.text, ...notes].filter(Boolean).join(' — ')
  }
  return `${stdout}\n${stderr}`.trim() || err?.message || 'unknown error'
}

function runJson(sql) {
  // stderr is piped rather than inherited so a failure's text is available to classify.
  const out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE_NAME, locationFlag, ...envFlags, '--command', sql, '--json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const parsed = parseWranglerJson(out)
  if (parsed === null) throw new Error(`Unparseable wrangler output: ${out.slice(0, 300)}`)
  const first = Array.isArray(parsed) ? parsed[0] : parsed
  if (first?.error) throw new Error(wranglerErrorText({ stdout: out }))
  return parsed
}

function getQueryRows(res) {
  const first = Array.isArray(res) ? res[0] : res
  const results = first?.results
  return Array.isArray(results) ? results : []
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function runFile(filePath) {
  execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE_NAME, locationFlag, ...envFlags, '--file', filePath, '--yes'],
    { stdio: 'inherit' },
  )
}

// Both a missing tracker table and a transient fault (network blip, expired auth, D1 5xx)
// make this query throw, but they must not be treated alike: assuming "empty tracker" on a
// fault reports every migration as pending, so `--check` exits 2 and db:migrate:remote goes
// on to re-apply the schema from 0001 against a fully-migrated database. Only a positively
// identified missing table counts as a fresh DB; everything else is retried, then fatal.
const MISSING_TRACKER_RE = /no such table:\s*__drizzle_migrations/i
const LOAD_ATTEMPTS = 3

function loadAppliedHashes() {
  for (let attempt = 1; ; attempt++) {
    try {
      const rows = getQueryRows(runJson('SELECT hash FROM __drizzle_migrations'))
      return new Set(rows.map((r) => r?.hash).filter(Boolean))
    } catch (err) {
      const detail = wranglerErrorText(err)
      if (MISSING_TRACKER_RE.test(detail)) {
        console.log(`[db-migrate] No __drizzle_migrations table on ${locationLabel} — treating as a fresh database.`)
        return new Set()
      }
      if (attempt >= LOAD_ATTEMPTS) {
        console.error(`[db-migrate] Could not read __drizzle_migrations from ${locationLabel} after ${LOAD_ATTEMPTS} attempts: ${detail}`)
        console.error('[db-migrate] Aborting instead of assuming an empty tracker, which would re-apply every migration.')
        process.exit(1)
      }
      console.warn(`[db-migrate] Could not read __drizzle_migrations (${detail}) — retrying, attempt ${attempt + 1}/${LOAD_ATTEMPTS}…`)
      sleepSync(attempt * 1500)
    }
  }
}

console.log(`[db-migrate] Target: ${locationLabel} (${MIGRATIONS_DIR})`)
const appliedHashes = loadAppliedHashes()

// Collect and sort all migration files
const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()

const baselineHash = BASELINE.replace('.sql', '')
const pendingFiles = files.filter((f) => !appliedHashes.has(f.replace('.sql', '')))

if (checkOnly) {
  if (pendingFiles.length > 0) {
    console.log(`[db-migrate] ${pendingFiles.length} pending migration(s) on ${locationLabel}: ${pendingFiles.join(', ')}`)
    process.exit(2)
  }
  console.log(`[db-migrate] No pending migrations on ${locationLabel}.`)
  process.exit(0)
}

let applied = 0

// Ensure baseline runs first (idempotent — safe to re-run)
const baselinePath = join(MIGRATIONS_DIR, BASELINE)

if (!appliedHashes.has(baselineHash)) {
  console.log(`[db-migrate] Applying baseline: ${BASELINE}`)
  runFile(baselinePath)
  appliedHashes.add(baselineHash)
  applied++
} else {
  console.log(`[db-migrate] Baseline already applied, skipping`)
}

// Apply remaining migrations in order
for (const file of files) {
  if (file === BASELINE) continue
  const hash = file.replace('.sql', '')
  if (appliedHashes.has(hash)) {
    console.log(`[db-migrate] Already applied: ${file}`)
    continue
  }
  console.log(`[db-migrate] Applying: ${file}`)
  runFile(join(MIGRATIONS_DIR, file))
  appliedHashes.add(hash)
  applied++
}

console.log(`[db-migrate] Done. ${applied} new migration(s) applied to ${locationLabel}.`)
