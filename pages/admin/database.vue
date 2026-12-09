<template>
  <div class="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <div class="mb-1 flex items-center gap-2 text-sm text-slate-500">
      <NuxtLink to="/admin" class="hover:text-slate-700">Admin</NuxtLink>
      <span>/</span>
      <span class="text-slate-800">Database Performance</span>
    </div>
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">Database Performance</h1>
        <p class="mt-1 text-sm text-slate-500">
          Storage, query volume, and index health for the D1 database
        </p>
      </div>
    </div>

    <p
      v-if="actionError"
      role="alert"
      data-test="database-action-error"
      class="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {{ actionError }}
    </p>


    <div v-if="pending" class="py-16 text-center text-sm text-slate-400">Loading…</div>

    <div v-else-if="data" class="space-y-8">
      <div
        v-if="notice"
        data-test="database-cf-notice"
        class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
      >
        {{ notice }}
      </div>

      <!-- Health findings first: this is the actionable part of the page -->
      <section>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-slate-900">Health</h2>
          <button
            v-if="exemptCount"
            type="button"
            data-test="database-exempt-toggle"
            class="min-h-[44px] touch-manipulation rounded-lg px-4 text-sm font-medium transition-colors"
            :class="showExempt ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
            @click="showExempt = !showExempt"
          >
            {{ showExempt ? 'Hide' : 'Show' }} {{ exemptCount }} reviewed {{ exemptCount === 1 ? 'scan' : 'scans' }}
          </button>
        </div>
        <div v-if="!visibleFindings.length" data-test="database-health-clear" class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          No issues detected.
          <template v-if="exemptCount">{{ exemptCount }} scan{{ exemptCount === 1 ? '' : 's' }} already reviewed and left alone — press the button above to read why.</template>
        </div>
        <div v-else class="space-y-3" data-test="database-findings">
          <div
            v-for="(finding, i) in visibleFindings"
            :key="`${finding.code}-${i}`"
            :data-test="`finding-${finding.code}`"
            class="rounded-xl border px-4 py-3"
            :class="finding.severity === 'warn'
              ? 'border-amber-200 bg-amber-50'
              : 'border-slate-200 bg-white'"
          >
            <p class="text-sm font-semibold" :class="finding.severity === 'warn' ? 'text-amber-900' : 'text-slate-800'">
              {{ finding.title }}
            </p>
            <p class="mt-1 break-words font-mono text-xs" :class="finding.severity === 'warn' ? 'text-amber-800' : 'text-slate-500'">
              {{ finding.detail }}
            </p>
          </div>
        </div>
      </section>

      <!-- Storage -->
      <section class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-sm font-semibold text-slate-900">Storage</h2>
          <p class="text-xs text-slate-500">{{ data.cloudflare.databaseName }}</p>
        </div>
        <p class="mt-2 text-2xl font-bold text-slate-900" data-test="database-storage-size">
          {{ data.storage.currentBytes === null ? '—' : formatBytes(data.storage.currentBytes) }}
          <span class="text-sm font-medium text-slate-500">of {{ formatBytes(data.storage.limitBytes) }}</span>
        </p>
        <div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200">
          <div class="h-3 rounded-full transition-all" :class="[storageBarWidth, storageBarColor]" />
        </div>
        <p class="mt-2 text-xs text-slate-500">
          {{ data.storage.percentUsed === null ? 'Size unavailable' : `${data.storage.percentUsed}% used` }}
        </p>
      </section>

      <!-- Window selector + traffic -->
      <section>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-slate-900">Traffic</h2>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="w in WINDOWS"
              :key="w.value"
              type="button"
              :data-test="`window-${w.value}`"
              class="min-h-[44px] touch-manipulation rounded-lg px-4 text-sm font-medium transition-colors"
              :class="selectedWindow === w.value ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
              @click="selectedWindow = w.value"
            >
              {{ w.label }}
            </button>
            <button
              type="button"
              data-test="database-baseline-reset"
              :disabled="baselineSaving"
              class="min-h-[44px] touch-manipulation rounded-lg bg-slate-100 px-4 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-50"
              @click="setBaseline(false)"
            >
              Start from today
            </button>
          </div>
        </div>

        <p v-if="data.analyticsRange.baselineAt" data-test="database-baseline-note" class="mb-3 text-xs text-slate-500">
          Counting from {{ formatDateTime(data.analyticsRange.baselineAt) }}.
          <template v-if="!data.analyticsRange.clamped">The selected window already starts earlier, so it is in effect instead.</template>
          <button
            type="button"
            data-test="database-baseline-clear"
            :disabled="baselineSaving"
            class="font-medium text-blue-600 underline hover:text-blue-700 disabled:opacity-50"
            @click="setBaseline(true)"
          >
            Clear
          </button>
        </p>

        <div v-if="!data.totals" data-test="database-traffic-unavailable" class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          Query metrics unavailable for this window.
        </div>
        <div v-else data-test="database-summary" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div v-for="stat in summaryStats" :key="stat.key" :data-test="`stat-${stat.key}`" class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p class="text-2xl font-bold text-slate-900">{{ stat.value }}</p>
            <p class="mt-1 text-xs font-medium text-slate-500">{{ stat.label }}</p>
          </div>
        </div>
        <p class="mt-2 text-xs text-slate-400">
          Cloudflare retains 31 days of D1 analytics. These datasets are sampled — treat counts as
          directional, not billing-exact.
        </p>
      </section>

      <!-- Query insights -->
      <section>
        <h2 class="text-sm font-semibold text-slate-900">Queries</h2>
        <p data-test="database-queries-own-excluded" class="mb-3 mt-1 text-xs text-slate-500">
          This page's own row counts (Scan tables) are left out — they read whole tables on purpose.
          A query marked <span class="font-medium text-slate-600">Exempt</span> is one somebody reviewed and left alone; it still counts here, and Health says why.
        </p>
        <div class="mb-3">
          <AdminTabNav v-model="activeTab" :tabs="QUERY_TABS" />
        </div>
        <div v-if="!activeQueries.length" data-test="database-queries-empty" class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          No query data for this window.
        </div>
        <div v-else class="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th class="px-4 py-3">Query</th>
                  <th class="px-4 py-3 text-right">Calls</th>
                  <th class="hidden px-4 py-3 text-right sm:table-cell">Avg ms</th>
                  <th class="hidden px-4 py-3 text-right md:table-cell">P90 ms</th>
                  <th class="px-4 py-3 text-right">Rows read</th>
                  <th class="px-4 py-3 text-right">Per call</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="(row, i) in activeQueries" :key="`${activeTab}-${i}`" :data-test="`query-row-${i}`">
                  <td class="max-w-md px-4 py-3">
                    <button
                      type="button"
                      class="touch-manipulation break-words text-left font-mono text-xs text-slate-700 hover:text-blue-600"
                      :class="expanded === `${activeTab}-${i}` ? '' : 'line-clamp-2'"
                      @click="expanded = expanded === `${activeTab}-${i}` ? null : `${activeTab}-${i}`"
                    >
                      {{ row.query }}
                    </button>
                    <span
                      v-if="row.exempt"
                      :data-test="`query-exempt-${i}`"
                      :title="row.exempt.reason"
                      class="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                    >
                      Exempt
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-slate-700">{{ row.calls.toLocaleString() }}</td>
                  <td class="hidden px-4 py-3 text-right tabular-nums text-slate-700 sm:table-cell">{{ row.avgDurationMs }}</td>
                  <td class="hidden px-4 py-3 text-right tabular-nums text-slate-700 md:table-cell">{{ row.p90DurationMs }}</td>
                  <td class="px-4 py-3 text-right tabular-nums text-slate-700">{{ row.rowsRead.toLocaleString() }}</td>
                  <td
                    class="px-4 py-3 text-right font-semibold tabular-nums"
                    :class="row.rowsReadPerCall >= 10000 ? 'text-amber-700' : 'text-slate-500'"
                  >
                    {{ row.rowsReadPerCall.toLocaleString() }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Tables -->
      <section>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-slate-900">Tables</h2>
            <p class="mt-1 text-xs text-slate-500">
              {{ data.schema.tableCount }} tables, {{ data.schema.indexCount }} indexes.
              <template v-if="data.scan">Last scanned {{ formatAge(data.scan.scannedAt) }} ({{ data.scan.totalRows.toLocaleString() }} rows).</template>
              <template v-else>Row counts not measured yet.</template>
            </p>
          </div>
          <button
            type="button"
            data-test="database-scan"
            :disabled="scanning"
            class="min-h-[44px] touch-manipulation rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            @click="runScan"
          >
            {{ scanning ? 'Scanning…' : 'Scan tables' }}
          </button>
        </div>
        <p class="mb-3 text-xs text-amber-700">
          Scanning counts every row in every table, which D1 bills as reading every row. Run it
          occasionally, not routinely — the result is cached until you scan again.
        </p>

        <div class="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th class="px-4 py-3">Table</th>
                  <th class="px-4 py-3 text-right">Rows</th>
                  <th class="px-4 py-3 text-right">Indexes</th>
                  <th class="hidden px-4 py-3 md:table-cell">Kind</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="table in sortedTables" :key="table.name" :data-test="`table-row-${table.name}`">
                  <td class="px-4 py-3 font-mono text-xs text-slate-700">{{ table.name }}</td>
                  <td class="px-4 py-3 text-right tabular-nums text-slate-700">
                    {{ table.rowCount === null ? '—' : table.rowCount.toLocaleString() }}
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">
                    <span v-if="table.indexes.length" class="text-slate-700">{{ table.indexes.length }}</span>
                    <span v-else-if="table.autoIndexCount" class="text-slate-700" title="Indexed by its primary key or a unique constraint">key</span>
                    <span v-else-if="table.kind === 'table'" class="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">none</span>
                    <span v-else class="text-slate-400">—</span>
                  </td>
                  <td class="hidden px-4 py-3 text-xs text-slate-500 md:table-cell">{{ table.kind }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>

  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'

definePageMeta({ middleware: ['auth', 'admin'] })

type D1Window = '24h' | '7d' | '30d'

interface QueryRow {
  query: string
  calls: number
  totalDurationMs: number
  avgDurationMs: number
  p90DurationMs: number
  rowsRead: number
  rowsWritten: number
  rowsReturned: number
  rowsReadPerCall: number
  exempt: { source: string; reason: string; measured: string } | null
}

interface TableRow {
  name: string
  kind: 'table' | 'fts' | 'system'
  indexes: string[]
  autoIndexCount: number
  rowCount: number | null
}

interface Finding {
  severity: 'warn' | 'info'
  code: string
  title: string
  detail: string
}

interface DatabaseResponse {
  window: D1Window
  analyticsRange: { window: D1Window; since: string; until: string; baselineAt: string | null; clamped: boolean }
  generatedAt: string
  cloudflare: { status: string; message: string | null; databaseName: string; databaseInfoAvailable: boolean }
  storage: { currentBytes: number | null; limitBytes: number; percentUsed: number | null; series: { hour: string; sizeBytes: number }[] }
  totals: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number; responseBytes: number } | null
  latency: { p50: number; p90: number; p99: number } | null
  trend: { hour: string; readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number }[]
  topQueries: { byCalls: QueryRow[]; byDuration: QueryRow[]; byRowsRead: QueryRow[] }
  schema: { tableCount: number; indexCount: number; tables: TableRow[] }
  scan: { scannedAt: string; durationMs: number; totalRows: number } | null
  findings: Finding[]
}

const WINDOWS: { value: D1Window; label: string }[] = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
]

const QUERY_TABS = [
  { value: 'byRowsRead', label: 'Most rows read' },
  { value: 'byDuration', label: 'Slowest' },
  { value: 'byCalls', label: 'Most called' },
]

const selectedWindow = ref<D1Window>('7d')
const showExempt = ref(false)
const activeTab = ref<'byRowsRead' | 'byDuration' | 'byCalls'>('byRowsRead')
const expanded = ref<string | null>(null)
const scanning = ref(false)
const baselineSaving = ref(false)
const actionError = ref('')

const { data, pending } = useApiFetch<DatabaseResponse>('/api/admin/database', {
  key: 'admin-database',
  server: false,
  query: computed(() => ({ window: selectedWindow.value })),
})

const notice = computed(() => data.value?.cloudflare.message ?? null)

const activeQueries = computed<QueryRow[]>(() => data.value?.topQueries[activeTab.value] ?? [])

// Reviewed scans ride in the payload and are filtered here, so the switch is instant and costs no
// second round-trip to Cloudflare's analytics API.
const exemptCount = computed<number>(() => (data.value?.findings ?? []).filter((f) => f.code === 'exempt-query').length)
const visibleFindings = computed<Finding[]>(() =>
  showExempt.value ? (data.value?.findings ?? []) : (data.value?.findings ?? []).filter((f) => f.code !== 'exempt-query'),
)

// System and FTS shadow tables sort last — they are storage, not schema anyone acts on.
const KIND_ORDER: Record<TableRow['kind'], number> = { table: 0, fts: 1, system: 2 }
const sortedTables = computed<TableRow[]>(() =>
  [...(data.value?.schema.tables ?? [])].sort((a, b) => {
    if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
    if (a.rowCount !== null && b.rowCount !== null && a.rowCount !== b.rowCount) return b.rowCount - a.rowCount
    return a.name.localeCompare(b.name)
  }),
)

const summaryStats = computed(() => {
  const t = data.value?.totals
  const l = data.value?.latency
  if (!t) return []
  return [
    { key: 'read-queries', label: 'Read queries', value: compact(t.readQueries) },
    { key: 'write-queries', label: 'Write queries', value: compact(t.writeQueries) },
    { key: 'rows-read', label: 'Rows read', value: compact(t.rowsRead) },
    { key: 'rows-written', label: 'Rows written', value: compact(t.rowsWritten) },
    { key: 'p90', label: 'P90 batch time', value: l ? `${l.p90} ms` : '—' },
  ]
})

// Tailwind can only see class names that appear literally in the source, so the storage
// bar snaps to a fixed set of widths rather than using a computed style attribute.
const WIDTHS = ['w-0', 'w-[5%]', 'w-[10%]', 'w-1/4', 'w-1/2', 'w-3/4', 'w-[90%]', 'w-full']
const storageBarWidth = computed(() => {
  const pct = data.value?.storage.percentUsed ?? 0
  if (pct <= 0) return WIDTHS[0]
  if (pct < 5) return WIDTHS[1]
  if (pct < 10) return WIDTHS[2]
  if (pct < 25) return WIDTHS[3]
  if (pct < 50) return WIDTHS[4]
  if (pct < 75) return WIDTHS[5]
  if (pct < 90) return WIDTHS[6]
  return WIDTHS[7]
})

const storageBarColor = computed(() => {
  const pct = data.value?.storage.percentUsed ?? 0
  if (pct >= 90) return 'bg-red-500'
  if (pct >= 75) return 'bg-yellow-500'
  return 'bg-emerald-500'
})

function compact(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(value)
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} B`
}

function formatAge(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

async function runScan(): Promise<void> {
  scanning.value = true
  actionError.value = ''
  try {
    await apiFetch('/api/admin/database/scan', { method: 'POST', body: { force: true } })
    clearNuxtData('admin-database')
    await refreshNuxtData('admin-database')
  } catch (e) {
    actionError.value = apiErrorMessage(e, 'Could not scan the tables.')
  } finally {
    scanning.value = false
  }
}

async function setBaseline(clear: boolean): Promise<void> {
  baselineSaving.value = true
  actionError.value = ''
  try {
    await apiFetch('/api/admin/database/baseline', { method: 'POST', body: { clear } })
    clearNuxtData('admin-database')
    await refreshNuxtData('admin-database')
  } catch (e) {
    actionError.value = apiErrorMessage(e, clear ? 'Could not clear the baseline.' : 'Could not save the baseline.')
  } finally {
    baselineSaving.value = false
  }
}

useHead(() => ({ title: 'Database Performance — Admin' }))
</script>
