#!/usr/bin/env node

// Idempotent migrations runner for D1 (local or remote).
// - Runs each migration file exactly once, tracked in __drizzle_migrations.
// - Performance: loads all applied hashes in one wrangler call at startup.
//
// REPLACE: Change 'app-db' below to match the database_name in your wrangler.toml.
//
// Usage:
//   npm run db:migrate             # apply to local D1
//   npm run db:migrate:remote      # apply to production D1
//
// To add a new migration:
//   1. Create drizzle/migrations/0002_Short_Description.sql
//   2. Write your DDL, then add the tracking INSERT at the end:
//      INSERT INTO __drizzle_migrations (hash, created_at)
//      SELECT '0002_Short_Description', (unixepoch() * 1000)
//      WHERE NOT EXISTS (SELECT 1 FROM __drizzle_migrations WHERE hash = '0002_Short_Description');
//   3. Run: npm run db:migrate:both

import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// REPLACE: Change 'app-db' to match database_name in wrangler.toml
const DATABASE_NAME = process.env.DB_NAME || 'app-db'
const MIGRATIONS_DIR = join(__dirname, '..', 'drizzle', 'migrations')
const BASELINE = '0001_Initial_Database_Creation.sql'

const argv = process.argv.slice(2)
const isRemote = argv.includes('--remote')
const locationFlag = isRemote ? '--remote' : '--local'
const locationLabel = isRemote ? 'remote' : 'local'
const envFlags = process.env.WRANGLER_ENV ? ['--env', process.env.WRANGLER_ENV] : []

function runJson(sql) {
  const out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE_NAME, locationFlag, ...envFlags, '--command', sql, '--json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  )
  return JSON.parse(out)
}

function getQueryRows(res) {
  const first = Array.isArray(res) ? res[0] : res
  const results = first?.results
  return Array.isArray(results) ? results : []
}

function runFile(filePath) {
  execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE_NAME, locationFlag, ...envFlags, '--file', filePath, '--yes'],
    { stdio: 'inherit' },
  )
}

function loadAppliedHashes() {
  try {
    const res = runJson('SELECT hash FROM __drizzle_migrations')
    const rows = getQueryRows(res)
    return new Set(rows.map((r) => r?.hash).filter(Boolean))
  } catch {
    // Table doesn't exist yet on a fresh DB — start with an empty set.
    return new Set()
  }
}

console.log(`[db-migrate] Target: ${locationLabel} (${MIGRATIONS_DIR})`)
const appliedHashes = loadAppliedHashes()

// Collect and sort all migration files
const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()

// Ensure baseline runs first (idempotent — safe to re-run)
const baselinePath = join(MIGRATIONS_DIR, BASELINE)
const baselineHash = BASELINE.replace('.sql', '')

if (!appliedHashes.has(baselineHash)) {
  console.log(`[db-migrate] Applying baseline: ${BASELINE}`)
  runFile(baselinePath)
  appliedHashes.add(baselineHash)
} else {
  console.log(`[db-migrate] Baseline already applied, skipping`)
}

// Apply remaining migrations in order
let applied = 0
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
