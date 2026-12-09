#!/usr/bin/env node

// Restore a D1 backup SQL file.
// REPLACE: Change 'app-db' to match database_name in wrangler.toml.
//
// Usage:
//   node scripts/db-restore.mjs db-backups/backup-2025-01-01T00-00-00-local.sql
//   node scripts/db-restore.mjs db-backups/backup-2025-01-01T00-00-00-local.sql --remote

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { exitOnHelp } from './lib/cli-help.mjs'

exitOnHelp(import.meta.url)

// REPLACE: Change 'app-db' to your database name
const DATABASE_NAME = process.env.DB_NAME || 'app-db'

const argv = process.argv.slice(2)
const isRemote = argv.includes('--remote')
const filePath = argv.find((a) => !a.startsWith('--'))
const locationFlag = isRemote ? '--remote' : '--local'

if (!filePath) {
  console.error('Usage: node scripts/db-restore.mjs <backup-file.sql> [--remote]')
  process.exit(1)
}

if (!existsSync(filePath)) {
  console.error(`File not found: ${filePath}`)
  process.exit(1)
}

console.log(`[db-restore] Restoring ${filePath} to ${isRemote ? 'remote' : 'local'} D1...`)
execFileSync(
  'npx',
  ['wrangler', 'd1', 'execute', DATABASE_NAME, locationFlag, '--file', filePath, '--yes'],
  { stdio: 'inherit' },
)
console.log('[db-restore] Done.')
