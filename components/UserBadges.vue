<template>
  <span class="inline-flex flex-wrap gap-1">
    <span
      class="rounded-full px-2 py-0.5 text-xs font-medium"
      :class="role === 'admin' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'"
    >{{ role === 'admin' ? 'Admin' : 'User' }}</span>
    <span v-if="disabled" class="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Disabled</span>
  </span>
</template>

<script setup lang="ts">
import type { UserRole } from '~/utils/user-roles'

defineProps<{ role: UserRole; disabled: boolean }>()
</script>
