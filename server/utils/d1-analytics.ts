import { cfGraphqlQuery, type CfGraphqlConfig, type CfGraphqlFailure } from '~/server/utils/cf-graphql'
import { exemptQuery, isDatabasePageQuery } from '~/server/utils/db-deliberate-scans'

// Reads D1's own performance data from Cloudflare's GraphQL Analytics API. Field names
// below were taken from live schema introspection of AccountD1AnalyticsAdaptiveGroups /
// AccountD1StorageAdaptiveGroups / AccountD1QueriesAdaptiveGroups — the public docs list
// the datasets but not their full field sets.
//
// These datasets are adaptively sampled: counts are directional, not billing-exact.
export interface D1AnalyticsConfig extends CfGraphqlConfig {
  cloudflareD1DatabaseId?: string
}

export type D1Window = '24h' | '7d' | '30d'

// Cloudflare retains these datasets for 31 days, so 30d is the largest honest window.
export const D1_WINDOWS: D1Window[] = ['24h', '7d', '30d']

export function isD1Window(value: unknown): value is D1Window {
  return typeof value === 'string' && (D1_WINDOWS as string[]).includes(value)
}

export function windowSince(window: D1Window, now: Date): string {
  const hours = window === '24h' ? 24 : window === '7d' ? 24 * 7 : 24 * 30
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString()
}

export interface D1AnalyticsRange {
  window: D1Window
  since: string
  until: string
  baselineAt: string | null
  // True when the baseline, not the window, decided the start — the UI says so, because
  // otherwise the numbers silently disagree with the selected window button.
  clamped: boolean
}

// The stored baseline, or null if unset/cleared/malformed. A future timestamp is treated
// as unset rather than clamping the range to nothing.
export function parseAnalyticsBaseline(raw: string | null, now: Date): string | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'string') return null
    const at = new Date(parsed)
    if (Number.isNaN(at.getTime()) || at > now) return null
    return at.toISOString()
  } catch {
    return null
  }
}

export function resolveAnalyticsRange(window: D1Window, baselineAt: string | null, now: Date): D1AnalyticsRange {
  const windowStart = windowSince(window, now)
  const clamped = baselineAt !== null && baselineAt > windowStart
  return {
    window,
    since: clamped ? baselineAt! : windowStart,
    until: now.toISOString(),
    baselineAt,
    clamped,
  }
}

export type D1Status = 'ok' | CfGraphqlFailure

export interface D1Totals {
  readQueries: number
  writeQueries: number
  rowsRead: number
  rowsWritten: number
  responseBytes: number
}

export interface D1Latency {
  p50: number
  p90: number
  p99: number
}

export interface D1TrendPoint {
  hour: string
  readQueries: number
  writeQueries: number
  rowsRead: number
  rowsWritten: number
}

export interface D1StoragePoint {
  hour: string
  sizeBytes: number
}

export interface D1QueryRow {
  query: string
  calls: number
  totalDurationMs: number
  avgDurationMs: number
  p90DurationMs: number
  rowsRead: number
  rowsWritten: number
  rowsReturned: number
  // The number that matters: D1 bills on rows read, so a high per-call figure is the
  // signature of a query scanning a table instead of using an index.
  rowsReadPerCall: number
  // Set when someone has reviewed this scan and decided to leave it (EXEMPT_QUERIES in
  // server/utils/db-deliberate-scans.ts). The row still ranks; its warning is held back.
  exempt: { source: string; reason: string; measured: string } | null
}

export type D1QueryOrder = 'calls' | 'duration' | 'rowsRead'

const ORDER_BY: Record<D1QueryOrder, string> = {
  calls: 'count_DESC',
  duration: 'sum_queryDurationMs_DESC',
  rowsRead: 'sum_rowsRead_DESC',
}

// Query text is truncated for display; Cloudflare already strips bound parameters, but a
// literal inlined into SQL text would still show up, and the page is admin-only anyway.
const MAX_QUERY_CHARS = 400

// Fetched beyond what is shown so dropping the database page's own scans still leaves a full list.
const TOP_QUERIES_SHOWN = 20
const TOP_QUERIES_FETCH = 40

const ACCOUNT_FILTER = 'accounts(filter: { accountTag: $accountTag })'

interface GroupsResponse<K extends string, R> {
  viewer: { accounts: Record<K, R[]>[] }
}

function round(value: number, places = 2): number {
  const factor = 10 ** places
  return Math.round(value * factor) / factor
}

// Exemption is matched from the query text (server/utils/db-deliberate-scans.ts).
function exemptNote(query: string): D1QueryRow['exempt'] {
  const match = exemptQuery(query)
  return match ? { source: match.source, reason: match.reason, measured: match.measured } : null
}

// ─── Queries ─────────────────────────────────────────────────────────────────

interface TotalsRow {
  sum: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number; queryBatchResponseBytes: number }
}

export interface D1TotalsResult {
  status: D1Status
  totals: D1Totals | null
}

export async function queryD1Totals(config: D1AnalyticsConfig, since: string, until: string): Promise<D1TotalsResult> {

  const query = `
    query D1Totals($accountTag: string!, $db: string!, $since: Time!, $until: Time!) {
      viewer {
        ${ACCOUNT_FILTER} {
          d1AnalyticsAdaptiveGroups(
            limit: 10000
            filter: { datetime_geq: $since, datetime_leq: $until, databaseId: $db }
          ) {
            sum { readQueries writeQueries rowsRead rowsWritten queryBatchResponseBytes }
          }
        }
      }
    }
  `
  const result = await runGroups<'d1AnalyticsAdaptiveGroups', TotalsRow>(config, query, since, until)
  if (!result.ok) return { status: result.reason, totals: null }

  const totals = result.rows.reduce<D1Totals>(
    (acc, r) => ({
      readQueries: acc.readQueries + Number(r.sum.readQueries),
      writeQueries: acc.writeQueries + Number(r.sum.writeQueries),
      rowsRead: acc.rowsRead + Number(r.sum.rowsRead),
      rowsWritten: acc.rowsWritten + Number(r.sum.rowsWritten),
      responseBytes: acc.responseBytes + Number(r.sum.queryBatchResponseBytes),
    }),
    { readQueries: 0, writeQueries: 0, rowsRead: 0, rowsWritten: 0, responseBytes: 0 },
  )
  return { status: 'ok', totals }
}

interface LatencyRow {
  quantiles: { queryBatchTimeMsP50: number; queryBatchTimeMsP90: number; queryBatchTimeMsP99: number }
}

// Deliberately un-dimensioned: percentiles cannot be averaged or summed across buckets,
// so a window-wide P90 has to come from a query that groups the whole window at once.
export async function queryD1Latency(config: D1AnalyticsConfig, since: string, until: string): Promise<D1Latency | null> {

  const query = `
    query D1Latency($accountTag: string!, $db: string!, $since: Time!, $until: Time!) {
      viewer {
        ${ACCOUNT_FILTER} {
          d1AnalyticsAdaptiveGroups(
            limit: 1
            filter: { datetime_geq: $since, datetime_leq: $until, databaseId: $db }
          ) {
            quantiles { queryBatchTimeMsP50 queryBatchTimeMsP90 queryBatchTimeMsP99 }
          }
        }
      }
    }
  `
  const result = await runGroups<'d1AnalyticsAdaptiveGroups', LatencyRow>(config, query, since, until)
  const row = result.ok ? result.rows[0] : undefined
  if (!row) return null
  return {
    p50: round(Number(row.quantiles.queryBatchTimeMsP50)),
    p90: round(Number(row.quantiles.queryBatchTimeMsP90)),
    p99: round(Number(row.quantiles.queryBatchTimeMsP99)),
  }
}

interface TrendRow {
  dimensions: { datetimeHour: string }
  sum: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number }
}

export async function queryD1Trend(config: D1AnalyticsConfig, since: string, until: string): Promise<D1TrendPoint[]> {

  const query = `
    query D1Trend($accountTag: string!, $db: string!, $since: Time!, $until: Time!) {
      viewer {
        ${ACCOUNT_FILTER} {
          d1AnalyticsAdaptiveGroups(
            limit: 10000
            filter: { datetime_geq: $since, datetime_leq: $until, databaseId: $db }
            orderBy: [datetimeHour_ASC]
          ) {
            dimensions { datetimeHour }
            sum { readQueries writeQueries rowsRead rowsWritten }
          }
        }
      }
    }
  `
  const result = await runGroups<'d1AnalyticsAdaptiveGroups', TrendRow>(config, query, since, until)
  if (!result.ok) return []

  return result.rows.map((r) => ({
    hour: r.dimensions.datetimeHour,
    readQueries: Number(r.sum.readQueries),
    writeQueries: Number(r.sum.writeQueries),
    rowsRead: Number(r.sum.rowsRead),
    rowsWritten: Number(r.sum.rowsWritten),
  }))
}

interface StorageRow {
  dimensions: { datetimeHour: string }
  max: { databaseSizeBytes: number }
}

export async function queryD1Storage(config: D1AnalyticsConfig, since: string, until: string): Promise<D1StoragePoint[]> {

  const query = `
    query D1Storage($accountTag: string!, $db: string!, $since: Time!, $until: Time!) {
      viewer {
        ${ACCOUNT_FILTER} {
          d1StorageAdaptiveGroups(
            limit: 10000
            filter: { datetimeHour_geq: $since, datetimeHour_leq: $until, databaseId: $db }
            orderBy: [datetimeHour_ASC]
          ) {
            dimensions { datetimeHour }
            max { databaseSizeBytes }
          }
        }
      }
    }
  `
  const result = await runGroups<'d1StorageAdaptiveGroups', StorageRow>(config, query, since, until)
  if (!result.ok) return []

  return result.rows.map((r) => ({
    hour: r.dimensions.datetimeHour,
    sizeBytes: Number(r.max.databaseSizeBytes),
  }))
}

interface QueryInsightRow {
  count: number
  dimensions: { query: string }
  sum: { queryDurationMs: number; rowsRead: number; rowsWritten: number; rowsReturned: number }
  quantiles: { queryDurationMsP90: number }
}

export async function queryD1TopQueries(
  config: D1AnalyticsConfig,
  since: string,
  until: string,
  order: D1QueryOrder,
): Promise<D1QueryRow[]> {

  const query = `
    query D1TopQueries($accountTag: string!, $db: string!, $since: Time!, $until: Time!) {
      viewer {
        ${ACCOUNT_FILTER} {
          d1QueriesAdaptiveGroups(
            limit: ${TOP_QUERIES_FETCH}
            filter: { datetime_geq: $since, datetime_leq: $until, databaseId: $db }
            orderBy: [${ORDER_BY[order]}]
          ) {
            count
            dimensions { query }
            sum { queryDurationMs rowsRead rowsWritten rowsReturned }
            quantiles { queryDurationMsP90 }
          }
        }
      }
    }
  `
  const result = await runGroups<'d1QueriesAdaptiveGroups', QueryInsightRow>(config, query, since, until)
  if (!result.ok) return []

  return result.rows.filter((r) => !isDatabasePageQuery(r.dimensions.query)).slice(0, TOP_QUERIES_SHOWN).map((r) => {
    const calls = Number(r.count)
    const rowsRead = Number(r.sum.rowsRead)
    const totalDurationMs = Number(r.sum.queryDurationMs)
    return {
      // Matched before the truncation below, or a long exempt query would stop matching.
      exempt: exemptNote(r.dimensions.query),
      query: r.dimensions.query.length > MAX_QUERY_CHARS
        ? `${r.dimensions.query.slice(0, MAX_QUERY_CHARS)}…`
        : r.dimensions.query,
      calls,
      totalDurationMs: round(totalDurationMs),
      avgDurationMs: calls ? round(totalDurationMs / calls) : 0,
      p90DurationMs: round(Number(r.quantiles.queryDurationMsP90)),
      rowsRead,
      rowsWritten: Number(r.sum.rowsWritten),
      rowsReturned: Number(r.sum.rowsReturned),
      rowsReadPerCall: calls ? Math.round(rowsRead / calls) : 0,
    }
  })
}

type GroupsOutcome<R> = { ok: true; rows: R[] } | { ok: false; reason: CfGraphqlFailure }

async function runGroups<K extends string, R>(
  config: D1AnalyticsConfig,
  query: string,
  since: string,
  until: string,
): Promise<GroupsOutcome<R>> {
  if (!config.cloudflareD1DatabaseId) return { ok: false, reason: 'credentials-missing' }

  const result = await cfGraphqlQuery<GroupsResponse<K, R>>(config, query, {
    accountTag: config.cloudflareAccountId,
    db: config.cloudflareD1DatabaseId,
    since,
    until,
  })
  if (!result.ok) return { ok: false, reason: result.reason }

  const account = result.data.viewer.accounts[0]
  if (!account) return { ok: false, reason: 'no-data' }
  const rows = Object.values(account)[0] as R[] | undefined
  return { ok: true, rows: rows ?? [] }
}

// ─── REST: database metadata ─────────────────────────────────────────────────

export interface D1DatabaseInfo {
  name: string
  version: string
  numTables: number
  fileSizeBytes: number
  readReplication: string | null
}

// Needs a "D1: Read" API token permission, which the Account-Analytics-scoped token used
// for everything else does NOT have — it 401s. Returns null on any failure so the page
// still renders; this endpoint only adds table count / version / replication mode on top
// of what d1StorageAdaptiveGroups already provides.
export async function fetchD1DatabaseInfo(config: D1AnalyticsConfig): Promise<D1DatabaseInfo | null> {
  if (!config.cloudflareAccountId || !config.cloudflareApiToken || !config.cloudflareD1DatabaseId) return null

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${config.cloudflareAccountId}/d1/database/${config.cloudflareD1DatabaseId}`,
      { headers: { Authorization: `Bearer ${config.cloudflareApiToken}` } },
    )
    if (!res.ok) return null

    const body = (await res.json()) as {
      success?: boolean
      result?: { name?: string; version?: string; num_tables?: number; file_size?: number; read_replication?: { mode?: string } }
    }
    if (!body.success || !body.result) return null

    return {
      name: body.result.name ?? 'unknown',
      version: body.result.version ?? 'unknown',
      numTables: Number(body.result.num_tables ?? 0),
      fileSizeBytes: Number(body.result.file_size ?? 0),
      readReplication: body.result.read_replication?.mode ?? null,
    }
  } catch {
    return null
  }
}
