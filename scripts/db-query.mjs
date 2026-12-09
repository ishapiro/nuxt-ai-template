#!/usr/bin/env node

// Read-only views of the LOCAL D1 database.
//
//   npm run db:tables      # list tables
//   npm run db:users       # list users (id, email, name, role, disabled/deleted)
//
import { execFileSync } from 'node:child_process'
import { exitOnHelp } from './lib/cli-help.mjs'
import { databaseName } from './lib/db-name.mjs'

exitOnHelp(import.meta.url)

const QUERIES = {
  tables: "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  users: 'SELECT id, email, name, role, disabled_at, deleted_at FROM users ORDER BY id',
}

const view = process.argv[2]
const sql = QUERIES[view]
if (!sql) {
  console.error(`Usage: node scripts/db-query.mjs <${Object.keys(QUERIES).join('|')}>`)
  process.exit(1)
}

execFileSync('npx', ['wrangler', 'd1', 'execute', databaseName(), '--local', '--command', sql], { stdio: 'inherit' })
