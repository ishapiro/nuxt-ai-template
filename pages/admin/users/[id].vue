<template>
  <div class="mx-auto max-w-3xl px-4 py-8 sm:px-6">
    <div class="mb-1 flex items-center gap-2 text-sm text-slate-500">
      <NuxtLink to="/admin" class="hover:text-slate-700">Admin</NuxtLink>
      <span>/</span>
      <NuxtLink to="/admin/users" class="hover:text-slate-700">Users</NuxtLink>
      <span>/</span>
      <span class="truncate text-slate-800">{{ user?.email ?? '…' }}</span>
    </div>

    <p v-if="pending && !data" class="mt-6 text-sm text-slate-500">Loading…</p>
    <p v-else-if="error" data-test="user-error" class="mt-6 text-sm text-red-600">
      {{ error.statusCode === 404 ? 'User not found.' : 'Could not load this user.' }}
    </p>

    <template v-else-if="user">
      <div class="mb-6 flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-bold text-slate-800" data-test="user-heading">{{ user.name || user.email }}</h1>
        <UserBadges :role="user.role" :disabled="!!user.disabledAt" />
        <span v-if="user.deletedAt" class="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-white">Deleted</span>
      </div>

      <!-- Details -->
      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><dt class="text-xs text-slate-500">Email</dt><dd class="text-slate-900" data-test="user-email">{{ user.email }}</dd></div>
          <div><dt class="text-xs text-slate-500">Google account linked</dt><dd class="text-slate-900">{{ user.googleLinked ? 'Yes' : 'No' }}</dd></div>
          <div><dt class="text-xs text-slate-500">Password set</dt><dd class="text-slate-900" data-test="user-has-password">{{ user.hasPassword ? 'Yes' : 'No' }}</dd></div>
          <div><dt class="text-xs text-slate-500">Joined</dt><dd class="text-slate-900">{{ formatDateTime(user.createdAt) }}</dd></div>
          <div><dt class="text-xs text-slate-500">Last sign-in</dt><dd class="text-slate-900">{{ formatDateTime(user.lastLoginAt) }}</dd></div>
          <div v-if="user.disabledAt"><dt class="text-xs text-slate-500">Disabled</dt><dd class="text-slate-900">{{ formatDateTime(user.disabledAt) }}</dd></div>
        </dl>
      </section>

      <!-- Actions -->
      <section v-if="!user.deletedAt" class="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 class="mb-3 text-sm font-semibold text-slate-800">Manage</h2>

        <form class="mb-4 flex flex-wrap items-end gap-3" @submit.prevent="saveName">
          <div class="w-full sm:w-64">
            <label class="mb-1 block text-xs font-medium text-slate-600" for="user-name">Name</label>
            <input
              id="user-name"
              v-model="nameDraft"
              data-test="user-name"
              type="text"
              maxlength="100"
              class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
          </div>
          <button
            type="submit"
            data-test="user-name-save"
            :disabled="busy"
            class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >Save name</button>
        </form>

        <div class="flex flex-wrap gap-3">
          <button
            type="button"
            data-test="user-role-toggle"
            :disabled="busy || isSelf"
            :title="isSelf ? 'You cannot change your own role' : undefined"
            class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            @click="patch({ role: user.role === 'admin' ? 'user' : 'admin' })"
          >{{ user.role === 'admin' ? 'Remove admin' : 'Make admin' }}</button>
          <button
            type="button"
            data-test="user-disable-toggle"
            :disabled="busy || isSelf"
            class="min-h-[44px] touch-manipulation rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
            :class="user.disabledAt ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'"
            @click="patch({ disabled: !user.disabledAt })"
          >{{ user.disabledAt ? 'Enable account' : 'Disable account' }}</button>
          <button
            v-if="!confirmingDelete"
            type="button"
            data-test="user-delete"
            :disabled="busy || isSelf"
            class="min-h-[44px] touch-manipulation rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            @click="confirmingDelete = true"
          >Delete…</button>
          <span v-else class="flex flex-wrap items-center gap-2">
            <span class="text-sm text-red-700">Delete this account? They will be signed out and cannot sign back in.</span>
            <button
              type="button"
              data-test="user-delete-confirm"
              :disabled="busy"
              class="min-h-[44px] touch-manipulation rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              @click="deleteUser"
            >Delete</button>
            <button
              type="button"
              class="min-h-[44px] touch-manipulation rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              @click="confirmingDelete = false"
            >Cancel</button>
          </span>
        </div>
        <p v-if="isSelf" class="mt-2 text-xs text-slate-500">This is your account — change it from <NuxtLink to="/account" class="text-blue-700 hover:underline">My account</NuxtLink>.</p>
        <p v-if="actionMessage" data-test="user-action-message" class="mt-3 text-sm text-emerald-700">{{ actionMessage }}</p>
        <p v-if="actionError" data-test="user-action-error" class="mt-3 text-sm text-red-600">{{ actionError }}</p>
      </section>

      <!-- Password reset -->
      <section v-if="!user.deletedAt && !isSelf" class="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 class="mb-1 text-sm font-semibold text-slate-800">{{ user.hasPassword ? 'Reset password' : 'Set a password' }}</h2>
        <p class="mb-3 text-xs text-slate-500">
          Ends every session they have open. Give them the password privately; they can change it from their account page.
        </p>
        <form class="space-y-3 sm:max-w-md" @submit.prevent="resetPassword">
          <SetPasswordFields
            v-model="newPassword"
            v-model:confirm="confirmPassword"
            :errors="passwordErrors"
            :busy="busy"
            id-prefix="user-password"
          />
          <button
            type="submit"
            data-test="user-password-save"
            :disabled="busy || !newPassword || !confirmPassword"
            class="min-h-[44px] touch-manipulation rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >Save password</button>
        </form>
        <p v-if="passwordMessage" data-test="user-password-message" class="mt-2 text-sm text-emerald-700">{{ passwordMessage }}</p>
      </section>

      <!-- Activity -->
      <section class="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 class="mb-3 text-sm font-semibold text-slate-800">Password activity</h2>
        <p v-if="!data?.passwordActivity.length" class="text-sm text-slate-500">None.</p>
        <ul v-else class="divide-y divide-slate-100 text-sm" data-test="user-password-activity">
          <li v-for="e in data.passwordActivity" :key="e.id" class="flex justify-between gap-3 py-2">
            <span class="text-slate-700">{{ PASSWORD_EVENT_LABELS[e.kind] ?? e.kind }}<span v-if="e.actorUserId && e.actorUserId !== user.id" class="text-slate-400"> · by admin #{{ e.actorUserId }}</span></span>
            <span class="shrink-0 text-slate-500">{{ formatDateTime(e.createdAt) }}</span>
          </li>
        </ul>
      </section>

      <section class="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 class="mb-3 text-sm font-semibold text-slate-800">Recent errors</h2>
        <p v-if="!data?.recentErrors.length" class="text-sm text-slate-500">None.</p>
        <ul v-else class="divide-y divide-slate-100 text-sm" data-test="user-recent-errors">
          <li v-for="e in data.recentErrors" :key="e.id" class="py-2">
            <div class="flex justify-between gap-3">
              <span class="font-mono text-xs text-slate-600">{{ e.statusCode ?? '—' }} {{ e.path ?? e.source }}</span>
              <span class="shrink-0 text-slate-500">{{ formatDateTime(e.createdAt) }}</span>
            </div>
            <p class="mt-0.5 break-words text-slate-800">{{ e.message }}</p>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage, apiFieldErrors } from '~/utils/api-error'
import { formatDateTime } from '~/utils/format-date'
import { validatePasswordPair, type PasswordField } from '~/utils/password-policy'
import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'
import type { UserRole } from '~/utils/user-roles'

definePageMeta({ middleware: ['auth', 'admin'] })

interface UserDetail {
  id: number
  email: string
  name: string | null
  role: UserRole
  googleLinked: boolean
  hasPassword: boolean
  createdAt: string
  lastLoginAt: string | null
  disabledAt: string | null
  deletedAt: string | null
}
interface UserDetailResponse {
  user: UserDetail
  passwordActivity: { id: number; kind: string; actorUserId: number | null; createdAt: string }[]
  recentErrors: { id: number; source: string; path: string | null; statusCode: number | null; message: string; createdAt: string }[]
}

const PASSWORD_EVENT_LABELS: Record<string, string> = {
  login_ok: 'Signed in with password',
  login_fail: 'Wrong password',
  set: 'Set a password',
  change_self: 'Changed their password',
  change_admin: 'Password set by an admin',
  probe: 'Sign-in lookup',
}

const route = useRoute()
const userId = computed(() => route.params.id as string)

const { data, pending, error, refresh } = useApiFetch<UserDetailResponse>(() => `/api/admin/users/${userId.value}`, {
  key: 'admin-user-detail',
  server: false,
})
const user = computed(() => data.value?.user ?? null)
useHead({ title: () => `${user.value?.email ?? 'User'} · Admin` })

const { data: session } = useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })
const isSelf = computed(() => !!user.value && session.value?.user?.id === user.value.id)

const nameDraft = ref('')
watch(user, (u) => { nameDraft.value = u?.name ?? '' }, { immediate: true })

const busy = ref(false)
const confirmingDelete = ref(false)
const actionMessage = ref('')
const actionError = ref('')

async function runAction(action: () => Promise<unknown>, success: string) {
  busy.value = true
  actionMessage.value = ''
  actionError.value = ''
  try {
    await action()
    actionMessage.value = success
    // The list page shows role and status too.
    clearNuxtData('admin-users')
    await refresh()
    // Renaming yourself: the nav and footer show the name from the session.
    if (isSelf.value) await refreshNuxtData(SESSION_KEY)
  } catch (err: unknown) {
    actionError.value = apiErrorMessage(err, 'That did not work. Please try again.')
  } finally {
    busy.value = false
  }
}

function patch(body: { role?: UserRole; disabled?: boolean; name?: string }) {
  const success = body.role ? 'Role updated.' : body.disabled === true ? 'Account disabled — they have been signed out.' : body.disabled === false ? 'Account enabled.' : 'Saved.'
  return runAction(() => apiFetch(`/api/admin/users/${userId.value}`, { method: 'PATCH', body }), success)
}

function saveName() {
  return patch({ name: nameDraft.value })
}

async function deleteUser() {
  await runAction(() => apiFetch(`/api/admin/users/${userId.value}`, { method: 'DELETE' }), 'Account deleted.')
  confirmingDelete.value = false
}

const newPassword = ref('')
const confirmPassword = ref('')
const passwordErrors = ref<Partial<Record<PasswordField, string>>>({})
const passwordMessage = ref('')

async function resetPassword() {
  passwordErrors.value = {}
  passwordMessage.value = ''
  const localErrors = validatePasswordPair(newPassword.value, confirmPassword.value, { email: user.value?.email })
  if (Object.keys(localErrors).length) {
    passwordErrors.value = localErrors
    return
  }
  busy.value = true
  try {
    await apiFetch(`/api/admin/users/${userId.value}/password`, {
      method: 'POST',
      body: { password: newPassword.value, confirmPassword: confirmPassword.value },
    })
    newPassword.value = ''
    confirmPassword.value = ''
    passwordMessage.value = 'Password saved. Their open sessions have been ended.'
    await refresh()
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<PasswordField>(err)
    passwordErrors.value = Object.keys(fieldErrors).length ? fieldErrors : { password: apiErrorMessage(err, 'Could not save the password.') }
  } finally {
    busy.value = false
  }
}
</script>
