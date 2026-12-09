<template>
  <div class="mx-auto max-w-4xl px-4 py-8 sm:px-6">
    <div class="mb-1 flex items-center gap-2 text-sm text-slate-500">
      <NuxtLink to="/admin" class="hover:text-slate-700">Admin</NuxtLink>
      <span>/</span>
      <span class="text-slate-800">Errors</span>
    </div>

    <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold text-slate-800">Error log</h1>
      <button
        v-if="errors.length && !confirmingClear"
        type="button"
        data-test="errors-clear"
        class="min-h-[44px] touch-manipulation rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
        @click="confirmingClear = true"
      >Clear all…</button>
    </div>

    <form
      v-if="confirmingClear"
      data-test="errors-clear-form"
      class="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
      @submit.prevent="clearAll"
    >
      <div>
        <label for="errors-clear-confirm" class="mb-1 block text-sm text-red-800">
          Type <span class="font-mono font-semibold">{{ CLEAR_ERRORS_CONFIRMATION }}</span> to delete every entry.
        </label>
        <input
          id="errors-clear-confirm"
          v-model="confirmText"
          data-test="errors-clear-confirm"
          type="text"
          autocomplete="off"
          class="min-h-[44px] w-40 touch-manipulation rounded-lg border border-red-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
        >
      </div>
      <button
        type="submit"
        data-test="errors-clear-submit"
        :disabled="clearing || confirmText !== CLEAR_ERRORS_CONFIRMATION"
        class="min-h-[44px] touch-manipulation rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
      >{{ clearing ? 'Clearing…' : 'Clear the log' }}</button>
      <button
        type="button"
        class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        @click="confirmingClear = false; confirmText = ''"
      >Cancel</button>
    </form>

    <p class="mb-6 text-sm text-slate-500">
      Unhandled server errors (5xx) and failures the code chose to record, such as email sends.
      Expected client errors (401/404/409/422) are not recorded.
    </p>

    <p v-if="actionError" role="alert" data-test="errors-action-error" class="mb-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {{ actionError }}
    </p>

    <div class="mb-6 flex flex-wrap gap-2" data-test="errors-tabs">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        :data-test="`errors-tab-${tab.value}`"
        class="min-h-[44px] touch-manipulation rounded-lg border px-4 py-2 text-sm font-medium"
        :class="activeTab === tab.value ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'"
        @click="activeTab = tab.value"
      >{{ tab.label }}</button>
    </div>

    <div v-if="pending && !data" class="py-12 text-center text-sm text-slate-400">Loading…</div>
    <div v-else-if="!errors.length" data-test="errors-empty" class="py-12 text-center text-sm text-slate-400">No errors logged.</div>

    <div v-else data-test="errors-list" class="space-y-3">
      <div
        v-for="err in errors"
        :key="err.id"
        :data-test="`error-row-${err.id}`"
        class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <button
          type="button"
          class="flex min-h-[44px] w-full touch-manipulation items-start gap-3 px-4 py-3 text-left hover:bg-slate-50"
          :aria-expanded="expandedId === err.id"
          @click="expandedId = expandedId === err.id ? null : err.id"
        >
          <span class="mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="sourceBadgeClass(err.source)">{{ err.source }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium text-slate-800">{{ err.message }}</span>
            <span class="mt-0.5 block text-xs text-slate-400">
              <span v-if="err.statusCode" class="font-mono">{{ err.statusCode }}</span>
              <span v-if="err.method || err.path"> · {{ err.method }} {{ err.path }}</span>
            </span>
          </span>
          <span class="shrink-0 text-xs text-slate-400">{{ formatDateTime(err.createdAt) }}</span>
        </button>

        <div v-if="expandedId === err.id" :data-test="`error-detail-${err.id}`" class="border-t border-slate-100 bg-slate-50 px-4 py-3">
          <dl class="space-y-1 text-xs text-slate-600">
            <div v-if="err.userId">
              <dt class="inline font-medium text-slate-700">User: </dt>
              <dd class="inline">
                <NuxtLink :to="`/admin/users/${err.userId}`" :data-test="`error-user-link-${err.id}`" class="text-blue-600 hover:underline">#{{ err.userId }}</NuxtLink>
              </dd>
            </div>
            <div><dt class="inline font-medium text-slate-700">Message: </dt><dd class="inline break-words">{{ err.message }}</dd></div>
          </dl>
          <pre v-if="err.detail" class="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">{{ prettyDetail(err.detail) }}</pre>
        </div>
      </div>
    </div>

    <TablePager v-model:page="page" :page-size="pageSize" :total="total" :pending="pending" label="error" test-id="errors" />
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'
import { CLEAR_ERRORS_CONFIRMATION } from '~/utils/admin-confirm'
import { formatDateTime } from '~/utils/format-date'

definePageMeta({ middleware: ['auth', 'admin'] })
useHead({ title: 'Errors · Admin' })

interface ErrorRow {
  id: number
  source: string
  method: string | null
  path: string | null
  statusCode: number | null
  message: string
  detail: string | null
  userId: number | null
  createdAt: string
}

// Add a tab when you add a logError source, or its rows only appear under "All".
const TABS = [
  { label: 'All', value: 'all' },
  { label: 'API', value: 'api' },
  { label: 'Email', value: 'email' },
]

const ERRORS_KEY = 'admin-errors-list'

// Honour ?source= so a link from elsewhere in the admin lands on the tab it names.
const requestedSource = useRoute().query.source
const activeTab = ref(TABS.some((t) => t.value === requestedSource) ? String(requestedSource) : 'all')

const page = ref(1)
watch(activeTab, () => { page.value = 1 })

const { data, pending, refresh } = useApiFetch<{ errors: ErrorRow[]; page: number; pageSize: number; total: number }>('/api/admin/errors', {
  key: ERRORS_KEY,
  server: false,
  query: computed(() => ({
    source: activeTab.value === 'all' ? undefined : activeTab.value,
    page: page.value > 1 ? page.value : undefined,
  })),
})

const errors = computed(() => data.value?.errors ?? [])
const total = computed(() => data.value?.total ?? 0)
const pageSize = computed(() => data.value?.pageSize ?? 25)

const expandedId = ref<number | null>(null)
const confirmingClear = ref(false)
const confirmText = ref('')
const clearing = ref(false)
const actionError = ref('')

async function clearAll() {
  clearing.value = true
  actionError.value = ''
  try {
    await apiFetch('/api/admin/errors', { method: 'DELETE', query: { confirm: confirmText.value } })
    confirmingClear.value = false
    confirmText.value = ''
    page.value = 1
    await refresh()
  } catch (e: unknown) {
    actionError.value = apiErrorMessage(e, 'Could not clear the error log.')
  } finally {
    clearing.value = false
  }
}

function sourceBadgeClass(source: string): string {
  if (source === 'api') return 'bg-red-100 text-red-700'
  if (source === 'email') return 'bg-amber-100 text-amber-700'
  return 'bg-slate-100 text-slate-600'
}

function prettyDetail(detail: string): string {
  try {
    return JSON.stringify(JSON.parse(detail), null, 2)
  } catch {
    return detail
  }
}
</script>
