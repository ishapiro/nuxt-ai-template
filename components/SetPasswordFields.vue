<template>
  <div class="space-y-3" data-test="set-password-fields">
    <div>
      <label :for="`${idPrefix}-new`" class="mb-1 block text-sm font-medium text-slate-700">
        {{ newLabel }}
      </label>
      <input
        :id="`${idPrefix}-new`"
        :value="modelValue"
        :data-test="`${idPrefix}-new`"
        type="password"
        autocomplete="new-password"
        :disabled="busy"
        :class="inputClass(!!errors.password)"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      >
      <p v-if="errors.password" :data-test="`${idPrefix}-new-error`" class="mt-1 text-xs text-red-600">
        {{ errors.password }}
      </p>
      <p v-else class="mt-1 text-xs text-slate-500">
        At least {{ PASSWORD_MIN }} characters. Anything you can remember and nobody can guess —
        a short phrase works well.
      </p>
    </div>

    <div>
      <label :for="`${idPrefix}-confirm`" class="mb-1 block text-sm font-medium text-slate-700">
        Confirm password
      </label>
      <input
        :id="`${idPrefix}-confirm`"
        :value="confirm"
        :data-test="`${idPrefix}-confirm`"
        type="password"
        autocomplete="new-password"
        :disabled="busy"
        :class="inputClass(!!errors.confirmPassword)"
        @input="$emit('update:confirm', ($event.target as HTMLInputElement).value)"
      >
      <p v-if="errors.confirmPassword" :data-test="`${idPrefix}-confirm-error`" class="mt-1 text-xs text-red-600">
        {{ errors.confirmPassword }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { PASSWORD_MIN, type PasswordField } from '~/utils/password-policy'

// The two-field password entry shared by the login set-password step, the account page,
// and the admin user page, so the rules hint reads identically everywhere.
withDefaults(defineProps<{
  modelValue: string
  confirm: string
  errors?: Partial<Record<PasswordField, string>>
  busy?: boolean
  idPrefix: string
  newLabel?: string
}>(), {
  errors: () => ({}),
  busy: false,
  newLabel: 'New password',
})

defineEmits<{ 'update:modelValue': [string]; 'update:confirm': [string] }>()

function inputClass(hasError: boolean): string {
  const base = 'min-h-[44px] w-full touch-manipulation rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 disabled:bg-slate-50'
  return hasError
    ? `${base} border-red-400 focus:border-red-500 focus:ring-red-500`
    : `${base} border-slate-300 focus:border-blue-500 focus:ring-blue-500`
}
</script>
