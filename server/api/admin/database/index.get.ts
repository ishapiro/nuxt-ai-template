import { useDb } from '~/server/utils/db'
import { describeSchema, parseTableScan, type TableInfo } from '~/server/utils/db-introspection'
import { getSetting, SETTING_KEYS } from '~/server/utils/settings'
import {
  fetchD1DatabaseInfo,
  isD1Window,
  parseAnalyticsBaseline,
  queryD1Latency,
  queryD1Storage,
  queryD1TopQueries,
  queryD1Totals,
  queryD1Trend,
  resolveAnalyticsRange,
  type D1AnalyticsConfig,
  type D1AnalyticsRange,
  type D1QueryRow,
  type D1Status,
  type D1Window,
} from '~/server/utils/d1-analytics'

// D1's per-database storage ceiling on the Workers Paid plan.
// https://developers.cloudflare.com/d1/platform/limits/
const D1_MAX_DATABASE_BYTES = 10 * 1024 ** 3

// A query reading this many rows per call is almost always scanning a table instead of
// using an index. D1 bills on rows read, so this is the finding that costs real money.
const ROWS_READ_PER_CALL_WARN = 10_000

// A query that returns most of what it reads is loading the table on purpose (an export, a
// full list), not missing an index — an index would read the same rows.
const ROWS_RETURNED_SHARE_OK = 0.5

// Below this a table can be scanned cheaply forever, so a missing index is informational
// rather than something worth acting on.
const LARGE_TABLE_ROWS = 5_000

const STATUS_MESSAGES: Record<D1Status, string | null> = {
  ok: null,
  'credentials-missing': 'Cloudflare analytics unavailable — NUXT_CLOUDFLARE_API_TOKEN, NUXT_CLOUDFLARE_ACCOUNT_ID, or NUXT_CLOUDFLARE_D1_DATABASE_ID is not set.',
  'permission-denied': 'Cloudflare analytics unavailable — the API token lacks the "Account Analytics: Read" permission.',
  'request-failed': 'Cloudflare analytics unavailable — the request to Cloudflare failed.',
  'no-data': 'Cloudflare returned no analytics data for this window.',
}

export interface HealthFinding {
  severity: 'warn' | 'info'
  code: 'unindexed-query' | 'exempt-query' | 'large-unindexed-table' | 'no-index' | 'storage-high' | 'latency-high' | 'scan-needed'
  title: string
  detail: string
}

const WINDOW_LABELS: Record<D1Window, string> = {
  '24h': 'the last 24 hours',
  '7d': 'the last 7 days',
  '30d': 'the last 30 days',
}

// Spelled out on every query finding because the window reaches back past any recent fix:
// an already-indexed query keeps reporting its old scan until the window rolls past the
// migration, which reads as a live regression unless the range is stated.
function rangeLabel(range: D1AnalyticsRange): string {
  const from = new Date(range.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return range.clamped
    ? `since the ${from} baseline`
    : `over ${WINDOW_LABELS[range.window]} (from ${from})`
}

function buildFindings(
  tables: TableInfo[],
  rowCounts: Map<string, number>,
  hasScan: boolean,
  topByRowsRead: D1QueryRow[],
  storagePercent: number | null,
  p90: number | null,
  range: D1AnalyticsRange,
): HealthFinding[] {
  const findings: HealthFinding[] = []
  const measured = rangeLabel(range)

  for (const q of topByRowsRead) {
    if (q.rowsReadPerCall < ROWS_READ_PER_CALL_WARN) continue
    if (q.rowsReturned >= q.rowsRead * ROWS_RETURNED_SHARE_OK) continue
    // A reviewed scan still reports, as info rather than a warning, carrying the reason someone
    // left it. The page hides these until "Show N reviewed scans" is pressed — it does not drop them
    // here, so the switch costs no second round-trip to Cloudflare.
    if (q.exempt) {
      findings.push({
        severity: 'info',
        code: 'exempt-query',
        title: `Exempt: reads ${q.rowsReadPerCall.toLocaleString()} rows per call`,
        detail: `${q.exempt.source}. ${q.exempt.reason} Left alone at ${q.exempt.measured}; measured ${measured} it is ${q.calls.toLocaleString()} calls reading ${q.rowsRead.toLocaleString()} rows to return ${q.rowsReturned.toLocaleString()}. Query: ${q.query}`,
      })
      continue
    }
    findings.push({
      severity: 'warn',
      code: 'unindexed-query',
      // The per-call figure goes in the title: several of these findings usually appear
      // at once, and it is the number that ranks them against each other.
      title: `Query reads ${q.rowsReadPerCall.toLocaleString()} rows per call`,
      detail: `Measured ${measured}: ${q.calls.toLocaleString()} calls read ${q.rowsRead.toLocaleString()} rows total but returned ${q.rowsReturned.toLocaleString()}. This is the signature of a full table scan — check for a missing index on the filtered columns. Query: ${q.query}`,
    })
  }

  // Unindexed tables that are already large get their own warning; the small ones are
  // collapsed into a single informational finding so they can't bury the warnings above.
  const small: string[] = []
  for (const t of tables) {
    // A composite PRIMARY KEY or UNIQUE constraint is a real index (sqlite_autoindex_*), just not an explicit one.
    if (t.kind !== 'table' || t.indexes.length > 0 || t.autoIndexCount > 0) continue
    const rows = rowCounts.get(t.name)
    if (rows !== undefined && rows > LARGE_TABLE_ROWS) {
      findings.push({
        severity: 'warn',
        code: 'large-unindexed-table',
        title: `${t.name} has ${rows.toLocaleString()} rows and no index`,
        detail: 'Every filtered query against this table scans all of it. Add an index on the columns it is queried by.',
      })
    } else {
      small.push(rows === undefined ? t.name : `${t.name} (${rows.toLocaleString()})`)
    }
  }
  if (small.length) {
    findings.push({
      severity: 'info',
      code: 'no-index',
      title: `${small.length} ${small.length === 1 ? 'table has' : 'tables have'} no explicit index`,
      detail: `Small enough that scanning them is currently cheap, so this is context rather than a problem: ${small.join(', ')}.`,
    })
  }

  if (storagePercent !== null && storagePercent >= 75) {
    findings.push({
      severity: 'warn',
      code: 'storage-high',
      title: `Database is at ${storagePercent}% of its 10 GB limit`,
      detail: 'D1 rejects writes once a database exceeds its storage limit. Archive or shard data before that happens.',
    })
  }

  if (p90 !== null && p90 >= 50) {
    findings.push({
      severity: 'warn',
      code: 'latency-high',
      title: `P90 query batch time is ${p90} ms`,
      detail: 'Most D1 query batches complete in under a millisecond. A high P90 usually points at the scanning queries listed above.',
    })
  }

  if (!hasScan) {
    findings.push({
      severity: 'info',
      code: 'scan-needed',
      title: 'Table sizes have not been measured',
      detail: 'Run a table scan to get per-table row counts. Without them, index findings below are based on schema alone and cannot tell a large table from an empty one.',
    })
  }

  // Warnings first — the informational items are context, and the page renders findings
  // in the order they arrive.
  return findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'warn' ? -1 : 1))
}

export default defineEventHandler(async (event) => {
  // Admin-only: this exposes raw query text and infrastructure internals, and the scan route
  // it pairs with costs billed reads.
  await requireAdmin(event)

  const query = getQuery(event)
  const window: D1Window = isD1Window(query.window) ? query.window : '7d'

  const config = useRuntimeConfig(event) as unknown as D1AnalyticsConfig
  const now = new Date()

  // Read serially, not inside the Promise.all below: `since` is an input to every
  // Cloudflare query in it. One small settings lookup is the whole cost.
  const baselineAt = parseAnalyticsBaseline(await getSetting(event, SETTING_KEYS.DB_ANALYTICS_BASELINE), now)
  const range = resolveAnalyticsRange(window, baselineAt, now)
  const { since, until } = range

  const db = useDb(event)

  const [schema, cachedScanRaw, totalsResult, latency, trend, storageSeries, byCalls, byDuration, byRowsRead, databaseInfo] =
    await Promise.all([
      describeSchema(db),
      getSetting(event, SETTING_KEYS.DB_TABLE_SCAN),
      queryD1Totals(config, since, until),
      queryD1Latency(config, since, until),
      queryD1Trend(config, since, until),
      queryD1Storage(config, since, until),
      queryD1TopQueries(config, since, until, 'calls'),
      queryD1TopQueries(config, since, until, 'duration'),
      queryD1TopQueries(config, since, until, 'rowsRead'),
      fetchD1DatabaseInfo(config),
    ])

  const scan = parseTableScan(cachedScanRaw)
  const rowCounts = new Map((scan?.counts ?? []).map((c) => [c.name, c.rowCount]))

  // Prefer the REST file_size (exact, current) and fall back to the latest hourly
  // storage bucket from GraphQL, which works with the analytics-only token.
  const latestStorage = storageSeries.length ? storageSeries[storageSeries.length - 1]!.sizeBytes : null
  const currentBytes = databaseInfo?.fileSizeBytes ?? latestStorage
  const percentUsed = currentBytes === null ? null : Math.round((currentBytes / D1_MAX_DATABASE_BYTES) * 1000) / 10

  const tables = schema.tables.map((t) => ({
    ...t,
    rowCount: rowCounts.get(t.name) ?? null,
  }))

  return {
    window,
    analyticsRange: range,
    generatedAt: until,
    cloudflare: {
      status: totalsResult.status,
      message: STATUS_MESSAGES[totalsResult.status],
      // Cloudflare reports on the database named by NUXT_CLOUDFLARE_D1_DATABASE_ID regardless of
      // which database this Worker is bound to (locally, a Miniflare file), so the UI has to say
      // so rather than imply they are the same.
      databaseName: databaseInfo?.name ?? (config.cloudflareD1DatabaseId ? `${config.cloudflareD1DatabaseId.slice(0, 8)}…` : 'not configured'),
      databaseInfoAvailable: databaseInfo !== null,
    },
    storage: {
      currentBytes,
      limitBytes: D1_MAX_DATABASE_BYTES,
      percentUsed,
      series: storageSeries,
    },
    totals: totalsResult.totals,
    latency,
    trend,
    topQueries: { byCalls, byDuration, byRowsRead },
    schema: { tableCount: schema.tableCount, indexCount: schema.indexCount, tables },
    scan: scan ? { scannedAt: scan.scannedAt, durationMs: scan.durationMs, totalRows: scan.totalRows } : null,
    findings: buildFindings(schema.tables, rowCounts, scan !== null, byRowsRead, percentUsed, latency?.p90 ?? null, range),
  }
})
