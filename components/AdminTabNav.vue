<template>
  <div>
    <!-- Dropdown on mobile, tab row on desktop -->
    <div class="sm:hidden">
      <label class="sr-only">Section</label>
      <select
        data-test="tab-select-mobile"
        :value="modelValue"
        class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="tab in tabs" :key="tab.value" :value="tab.value" :disabled="tab.disabled">{{ tab.label }}</option>
      </select>
    </div>
    <!-- Wraps rather than scrolls: nine tabs overflow a max-w-3xl detail page at 1024px, and an
         overflow-x row hides the tail with no visible affordance. -->
    <div class="hidden flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-flex" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        :data-test="`tab-${tab.value}`"
        role="tab"
        :aria-selected="modelValue === tab.value"
        :disabled="tab.disabled"
        class="min-h-[44px] touch-manipulation whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        :class="modelValue === tab.value
          ? 'bg-blue-600 text-white shadow-sm'
          : 'text-slate-600 hover:bg-white hover:text-slate-900'"
        @click="emit('update:modelValue', tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ modelValue: string; tabs: { value: string; label: string; disabled?: boolean }[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
