#!/usr/bin/env node

// Export D1 data to a SQL file for backup purposes.
// REPLACE: Change 'app-db' to match database_name in wrangler.toml.
// Add your own tables to the TABLES array as you extend the schema.
//
// Usage:
//   npm run db:backup           # backup local D1
//   npm run db:backup:remote    # backup production D1

import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { exitOnHelp } from './lib/cli-help.mjs'

exitOnHelp(import.meta.url)

// REPLACE: Change 'app-db' to your database name
const DATABASE_NAME = process.env.DB_NAME || 'app-db'

// REPLACE: Add tables here as you extend the schema
const TABLES = ['users']

const argv = process.argv.slice(2)
const isRemote = argv.includes('--remote')
const locationFlag = isRemote ? '--remote' : '--local'
const locationLabel = isRemote ? 'remote' : 'local'

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outDir = 'db-backups'
const outFile = join(outDir, `backup-${timestamp}-${locationLabel}.sql`)

mkdirSync(outDir, { recursive: true })
writeFileSync(outFile, `-- Backup of ${DATABASE_NAME} (${locationLabel}) at ${new Date().toISOString()}\n\n`)

for (const table of TABLES) {
  console.log(`[db-backup] Exporting table: ${table}`)
  try {
    execFileSync(
      'npx',
      ['wrangler', 'd1', 'export', DATABASE_NAME, locationFlag, '--table', table, '--output', `${outFile}.${table}.tmp`],
      { stdio: 'inherit' },
    )
  } catch (e) {
    console.warn(`[db-backup] Warning: could not export table ${table}:`, e.message)
  }
}

console.log(`[db-backup] Done. Output: ${outFile}`)
