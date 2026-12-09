import { sql } from 'drizzle-orm'
import type { Db } from '~/server/utils/db'

// Reads the live database's own structure out of sqlite_master. Two tiers:
//   - describeSchema() is cheap (metadata only, no table data) and runs on every page load
//   - scanTableRows() runs COUNT(*) over every table and is therefore billed by D1 as a
//     full read of every row. It must only ever run behind the explicit admin button.
//
// Note: SQLite's `dbstat` virtual table (which would give per-table *byte* sizes without
// counting) is not compiled into D1 — "no such table: dbstat". Row counts are the only
// per-table measure available.

export type TableKind = 'table' | 'fts' | 'system'

export interface TableInfo {
  name: string
  kind: TableKind
  // Explicit indexes only (sqlite_master.sql IS NOT NULL). Implicit indexes created by
  // PRIMARY KEY / UNIQUE constraints are counted separately so "no index" stays honest.
  indexes: string[]
  autoIndexCount: number
}

export interface SchemaDescription {
  tables: TableInfo[]
  tableCount: number
  indexCount: number
}

export interface TableRowCount {
  name: string
  rowCount: number
}

export interface TableScan {
  scannedAt: string
  durationMs: number
  totalRows: number
  counts: TableRowCount[]
}

interface MasterRow {
  name: string
  tblName: string | null
  sql: string | null
  type: string
}

// Table names come from sqlite_master, not user input, but they cannot be bound as
// parameters in `count(*) from <table>` — so they are still validated before being
// interpolated as raw SQL.
const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

function classify(name: string, ftsPrefixes: string[]): TableKind {
  // Leading underscore marks bookkeeping tables owned by SQLite, D1, or the migration
  // runner (__drizzle_migrations, _cf_METADATA) — no application table uses that prefix,
  // and flagging them for a missing index would be noise nobody can act on.
  if (name.startsWith('sqlite_') || name.startsWith('_')) return 'system'
  // FTS5 virtual tables each generate _data/_idx/_docsize/_config shadow tables; they
  // are real storage but are not schema the team can index or act on.
  if (ftsPrefixes.some((p) => name === p || name.startsWith(`${p}_`))) return 'fts'
  return 'table'
}

export async function describeSchema(db: Db): Promise<SchemaDescription> {
  const rows = await db.all<MasterRow>(sql`
    SELECT type, name, tbl_name as tblName, sql
    FROM sqlite_master
    WHERE type IN ('table', 'index')
  `)

  const ftsPrefixes = rows
    .filter((r) => r.type === 'table' && /CREATE VIRTUAL TABLE/i.test(r.sql ?? ''))
    .map((r) => r.name)

  const explicitByTable = new Map<string, string[]>()
  const autoByTable = new Map<string, number>()
  for (const r of rows) {
    if (r.type !== 'index' || !r.tblName) continue
    if (r.sql) {
      const list = explicitByTable.get(r.tblName) ?? []
      list.push(r.name)
      explicitByTable.set(r.tblName, list)
    } else {
      autoByTable.set(r.tblName, (autoByTable.get(r.tblName) ?? 0) + 1)
    }
  }

  const tables: TableInfo[] = rows
    .filter((r) => r.type === 'table')
    .map((r) => ({
      name: r.name,
      kind: classify(r.name, ftsPrefixes),
      indexes: (explicitByTable.get(r.name) ?? []).sort(),
      autoIndexCount: autoByTable.get(r.name) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    tables,
    tableCount: tables.filter((t) => t.kind === 'table').length,
    indexCount: rows.filter((r) => r.type === 'index' && r.sql).length,
  }
}

// EXPENSIVE — reads every row of every table once. Admin-button only; the result is
// cached in the settings table so repeat page loads don't re-pay it.
export async function scanTableRows(db: Db, schema: SchemaDescription): Promise<TableScan> {
  const started = Date.now()
  const targets = schema.tables.filter((t) => !t.name.startsWith('sqlite_') && SAFE_IDENTIFIER.test(t.name))

  const counts: TableRowCount[] = []
  for (const table of targets) {
    try {
      const [row] = await db.all<{ c: number }>(sql.raw(`SELECT count(*) as c FROM "${table.name}"`))
      counts.push({ name: table.name, rowCount: Number(row?.c ?? 0) })
    } catch {
      // A virtual/shadow table can refuse a plain count; skipping it is better than
      // failing the whole scan.
      continue
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    totalRows: counts.reduce((sum, c) => sum + c.rowCount, 0),
    counts,
  }
}

export function parseTableScan(raw: string | null): TableScan | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<TableScan>
    if (!parsed || typeof parsed.scannedAt !== 'string' || !Array.isArray(parsed.counts)) return null
    return {
      scannedAt: parsed.scannedAt,
      durationMs: Number(parsed.durationMs ?? 0),
      totalRows: Number(parsed.totalRows ?? 0),
      counts: parsed.counts.filter(
        (c): c is TableRowCount => !!c && typeof c.name === 'string' && typeof c.rowCount === 'number',
      ),
    }
  } catch {
    return null
  }
}
