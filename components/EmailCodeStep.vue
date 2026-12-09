<template>
  <div data-test="email-code-step" class="rounded-lg border border-blue-200 bg-blue-50 p-4">
    <p class="text-sm font-semibold text-slate-900">Check your email</p>
    <p class="mt-1 text-sm text-slate-700">
      We just sent an email to <span class="font-semibold text-slate-900">{{ email }}</span>.
      It contains a 6-character code made of letters and numbers.
    </p>
    <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
      <li>Open your email and find that message. If it isn't there within a minute or two, look in your spam or junk folder.</li>
      <li>Type the code from the email into the box below. Capital or small letters both work.</li>
      <li>Press the button under the box to finish.</li>
    </ol>
    <p v-if="devCode" data-test="email-dev-code" class="mt-3 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
      Development only — your code is <span class="font-mono font-semibold">{{ devCode }}</span>
    </p>
    <label :for="inputId" class="mt-3 block text-sm font-medium text-slate-700 mb-1">
      Verification code <span class="text-red-500">*</span>
    </label>
    <input
      :id="inputId"
      :value="modelValue"
      data-test="email-code-input"
      type="text"
      inputmode="text"
      autocapitalize="characters"
      autocorrect="off"
      spellcheck="false"
      maxlength="6"
      autocomplete="one-time-code"
      :class="inputClass"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? `${inputId}-error` : undefined"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
    <p v-if="error" :id="`${inputId}-error`" data-test="email-code-error" role="alert" class="mt-1 text-xs text-red-600">{{ error }}</p>
    <p class="mt-2 text-xs text-slate-600">
      Didn't get it, or did the code stop working? Codes last 15 minutes.
    </p>
    <button
      type="button"
      data-test="email-code-resend"
      :disabled="busy"
      class="min-h-[44px] touch-manipulation text-sm font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50"
      @click="$emit('resend')"
    >
      Send me a new code
    </button>
  </div>
</template>

<script setup lang="ts">
// The second step of any form that has to prove an address (email sign-in today). Written for
// someone who has never used a one-time code: what arrived, where to look for it, what to do
// with it. `devCode` is only ever set on a developer machine (server/utils/email-verification.ts).
const props = defineProps<{
  modelValue: string
  email: string
  devCode?: string
  error?: string
  busy?: boolean
  inputId?: string
}>()

defineEmits<{ 'update:modelValue': [string]; resend: [] }>()

const inputId = computed(() => props.inputId ?? 'email-code')
const inputClass = computed(() => {
  const base = 'min-h-[44px] w-full touch-manipulation rounded-lg border px-3 py-2 text-sm font-mono uppercase tracking-[0.3em] focus:outline-none focus:ring-1'
  return props.error
    ? `${base} border-red-400 focus:border-red-500 focus:ring-red-500`
    : `${base} border-slate-300 focus:border-blue-500 focus:ring-blue-500`
})
</script>
