<template>
  <div v-if="total > 0" :data-test="`${testId}-pagination`" class="mt-4 flex flex-wrap items-center justify-between gap-3">
    <p class="text-sm text-slate-500" :data-test="`${testId}-range`">
      Showing {{ rangeStart }}–{{ rangeEnd }} of {{ total }} {{ total === 1 ? label : plural }}
    </p>
    <div v-if="totalPages > 1" class="flex items-center gap-2">
      <button
        type="button"
        :data-test="`${testId}-prev`"
        :disabled="page <= 1 || pending"
        class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        @click="emit('update:page', page - 1)"
      >Previous</button>
      <span class="text-sm text-slate-500">Page {{ page }} of {{ totalPages }}</span>
      <button
        type="button"
        :data-test="`${testId}-next`"
        :disabled="page >= totalPages || pending"
        class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        @click="emit('update:page', page + 1)"
      >Next</button>
    </div>
  </div>
</template>

<script setup lang="ts">
// One pager for every paged table. Page-at-a-time rather than infinite scroll: the range line
// is also the answer to "how big is this really?", which a scrolling list never gives.
const props = withDefaults(defineProps<{
  page: number
  pageSize: number
  total: number
  pending?: boolean
  /** Singular noun for the rows, e.g. 'invoice'. */
  label: string
  /** Plural, when it is not the singular plus 's'. */
  plural?: string
  testId: string
}>(), { pending: false, plural: undefined })

const emit = defineEmits<{ (e: 'update:page', page: number): void }>()

const plural = computed(() => props.plural ?? `${props.label}s`)
const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const rangeStart = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1))
const rangeEnd = computed(() => Math.min(props.page * props.pageSize, props.total))
</script>
