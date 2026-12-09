<template>
  <div class="mx-auto max-w-content px-4 py-10">
    <h1 class="text-2xl font-bold text-slate-900">My account</h1>

    <p v-if="pending" class="mt-6 text-sm text-slate-500">Loading…</p>

    <template v-else-if="user">
      <!-- Profile -->
      <section data-test="account-profile" class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-base font-semibold text-slate-900">Profile</h2>
        <dl class="mt-3 text-sm">
          <dt class="font-medium text-slate-700">Email</dt>
          <dd data-test="account-email" class="mt-0.5 text-slate-900">{{ user.email }}</dd>
        </dl>
        <form class="mt-4 space-y-3" @submit.prevent="saveName">
          <div>
            <label for="account-name" class="mb-1 block text-sm font-medium text-slate-700">Name</label>
            <input
              id="account-name"
              v-model="name"
              data-test="account-name"
              type="text"
              autocomplete="name"
              maxlength="100"
              :disabled="nameBusy"
              class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
          </div>
          <button
            type="submit"
            data-test="account-name-save"
            :disabled="nameBusy"
            class="min-h-[44px] touch-manipulation rounded-xl bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {{ nameBusy ? 'Saving…' : 'Save name' }}
          </button>
          <p v-if="nameMessage" data-test="account-name-message" class="text-xs text-slate-600">{{ nameMessage }}</p>
        </form>
      </section>

      <!-- Password -->
      <section data-test="account-password" class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-base font-semibold text-slate-900">
          {{ user.hasPassword ? 'Change my password' : 'Set a password' }}
        </h2>
        <p class="mt-1 text-sm text-slate-500">
          With a password you can sign in with just your email address — no emailed code to wait for.
          Changing it signs you out on every other device.
        </p>
        <form class="mt-4 space-y-3" @submit.prevent="savePassword">
          <p v-if="user.hasPassword && user.canResetPassword" data-test="account-password-reset-note" class="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
            You just signed in with an emailed code, so you can choose a new password without the old one.
          </p>
          <div v-else-if="user.hasPassword">
            <label for="account-password-current" class="mb-1 block text-sm font-medium text-slate-700">
              Current password
            </label>
            <input
              id="account-password-current"
              v-model="currentPassword"
              data-test="account-password-current"
              type="password"
              autocomplete="current-password"
              :disabled="passwordBusy"
              class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
            <p v-if="passwordErrors.currentPassword" data-test="account-password-current-error" class="mt-1 text-xs text-red-600">
              {{ passwordErrors.currentPassword }}
            </p>
          </div>
          <SetPasswordFields
            v-model="newPassword"
            v-model:confirm="confirmPassword"
            :errors="passwordErrors"
            :busy="passwordBusy"
            id-prefix="account-password"
          />
          <button
            type="submit"
            data-test="account-password-save"
            :disabled="passwordBusy || !newPassword || !confirmPassword"
            class="min-h-[44px] touch-manipulation rounded-xl bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {{ passwordBusy ? 'Saving…' : (user.hasPassword ? 'Change password' : 'Set password') }}
          </button>
        </form>
        <p v-if="passwordSaved" data-test="account-password-success" class="mt-2 text-xs text-emerald-700">Password saved</p>
        <p v-if="passwordError" data-test="account-password-error" class="mt-2 text-xs text-red-600">{{ passwordError }}</p>
      </section>

      <a
        href="/api/auth/logout"
        data-test="account-sign-out"
        class="mt-6 inline-flex min-h-[44px] touch-manipulation items-center rounded-xl border border-slate-300 bg-white px-6 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Sign out
      </a>
    </template>
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage, apiFieldErrors } from '~/utils/api-error'
import { validatePasswordPair, type PasswordField } from '~/utils/password-policy'
import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

definePageMeta({ middleware: ['auth'] })
useHead({ title: 'My account' })

const { data, pending } = useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })
const user = computed(() => data.value?.user ?? null)

const name = ref('')
// The name alone, not the whole user: a session refresh after a password change must not
// throw away a name edit in progress.
watch(() => user.value?.name, (saved) => { name.value = saved ?? '' }, { immediate: true })
const nameBusy = ref(false)
const nameMessage = ref('')

async function saveName() {
  nameBusy.value = true
  nameMessage.value = ''
  try {
    await apiFetch<{ name: string | null }>('/api/account', { method: 'PATCH', body: { name: name.value } })
    await refreshNuxtData(SESSION_KEY)
    nameMessage.value = 'Saved'
  } catch (err: unknown) {
    nameMessage.value = apiFieldErrors<'name'>(err).name ?? apiErrorMessage(err, 'Could not save your name. Please try again.')
  } finally {
    nameBusy.value = false
  }
}

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordErrors = ref<Partial<Record<PasswordField, string>>>({})
const passwordBusy = ref(false)
const passwordSaved = ref(false)
const passwordError = ref('')

async function savePassword() {
  passwordErrors.value = {}
  passwordError.value = ''
  passwordSaved.value = false
  const localErrors = validatePasswordPair(newPassword.value, confirmPassword.value, { email: user.value?.email })
  if (Object.keys(localErrors).length) {
    passwordErrors.value = localErrors
    return
  }
  passwordBusy.value = true
  try {
    await apiFetch('/api/account/password', {
      method: 'POST',
      body: { currentPassword: currentPassword.value, password: newPassword.value, confirmPassword: confirmPassword.value },
    })
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    passwordSaved.value = true
    await refreshNuxtData(SESSION_KEY)
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<PasswordField>(err)
    if (Object.keys(fieldErrors).length) passwordErrors.value = fieldErrors
    else passwordError.value = apiErrorMessage(err, 'Could not save your password. Please try again.')
  } finally {
    passwordBusy.value = false
  }
}
</script>
