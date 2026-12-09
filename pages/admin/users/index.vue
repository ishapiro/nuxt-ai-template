<template>
  <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    <div class="mb-1 flex items-center gap-2 text-sm text-slate-500">
      <NuxtLink to="/admin" class="hover:text-slate-700">Admin</NuxtLink>
      <span>/</span>
      <span class="text-slate-800">Users</span>
    </div>
    <h1 class="mb-6 text-2xl font-bold text-slate-800">Users</h1>

    <!-- Add user -->
    <section class="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 class="mb-1 text-sm font-semibold text-slate-800">Add user</h2>
      <p class="mb-3 text-xs text-slate-500">
        Pre-register an email address. Leave the password blank and they get access the first time
        they sign in with Google or an emailed code. Set a password and they can sign in immediately.
      </p>
      <form data-test="add-user-form" class="flex flex-wrap items-end gap-3" @submit.prevent="addUser">
        <div class="w-full sm:w-auto">
          <label class="mb-1 block text-xs font-medium text-slate-600" for="add-user-email">
            Email <span class="text-red-500">*</span>
          </label>
          <input
            id="add-user-email"
            v-model="newEmail"
            data-test="add-user-email"
            type="email"
            required
            class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:w-56"
          >
        </div>
        <div class="w-full sm:w-auto">
          <label class="mb-1 block text-xs font-medium text-slate-600" for="add-user-name">Name</label>
          <input
            id="add-user-name"
            v-model="newName"
            data-test="add-user-name"
            type="text"
            maxlength="100"
            class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:w-48"
          >
        </div>
        <div class="w-full sm:w-auto">
          <label class="mb-1 block text-xs font-medium text-slate-600" for="add-user-role">Role</label>
          <select
            id="add-user-role"
            v-model="newRole"
            data-test="add-user-role"
            class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:w-32"
          >
            <option v-for="r in USER_ROLES" :key="r" :value="r">{{ roleLabel(r) }}</option>
          </select>
        </div>
        <div class="w-full sm:max-w-md">
          <SetPasswordFields
            v-model="newPassword"
            v-model:confirm="newConfirmPassword"
            :errors="passwordErrors"
            :busy="addBusy"
            id-prefix="add-user-password"
            new-label="Password (optional)"
          />
        </div>
        <button
          type="submit"
          data-test="add-user-submit"
          :disabled="addBusy"
          class="min-h-[44px] touch-manipulation rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {{ addBusy ? 'Adding…' : 'Add user' }}
        </button>
      </form>
      <p v-if="addSuccess" data-test="add-user-result" class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {{ addSuccess }}
      </p>
      <p v-if="addError" data-test="add-user-error" class="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {{ addError }}
      </p>
    </section>

    <!-- Search + filters -->
    <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <div class="flex-1">
        <label class="mb-1 block text-xs font-medium text-slate-600" for="user-search">Search</label>
        <input
          id="user-search"
          v-model="search"
          data-test="user-search"
          type="search"
          placeholder="Email or name…"
          class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
      </div>
      <div class="w-full sm:w-36">
        <label class="mb-1 block text-xs font-medium text-slate-600" for="user-role-filter">Role</label>
        <select
          id="user-role-filter"
          v-model="roleFilter"
          data-test="user-role-filter"
          class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="">All roles</option>
          <option v-for="r in USER_ROLES" :key="r" :value="r">{{ roleLabel(r) }}</option>
        </select>
      </div>
      <div class="w-full sm:w-36">
        <label class="mb-1 block text-xs font-medium text-slate-600" for="user-status-filter">Status</label>
        <select
          id="user-status-filter"
          v-model="statusFilter"
          data-test="user-status-filter"
          class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>
      <div class="w-full sm:w-40">
        <label class="mb-1 block text-xs font-medium text-slate-600" for="user-sort">Sort</label>
        <select
          id="user-sort"
          v-model="sort"
          data-test="user-sort"
          class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="joined">Newest first</option>
          <option value="lastLogin">Last sign-in</option>
        </select>
      </div>
    </div>

    <p v-if="pending && !data" class="text-sm text-slate-500">Loading…</p>
    <p v-else-if="error" data-test="users-error" class="text-sm text-red-600">Could not load users.</p>
    <p v-else-if="data && data.users.length === 0" data-test="users-empty" class="text-sm text-slate-500">No users match.</p>

    <template v-else-if="data">
      <!-- Cards on mobile -->
      <ul class="space-y-2 sm:hidden" data-test="users-cards">
        <li v-for="u in data.users" :key="u.id">
          <NuxtLink
            :to="`/admin/users/${u.id}`"
            :data-test="`user-card-${u.id}`"
            class="block min-h-[44px] touch-manipulation rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="truncate text-sm font-medium text-slate-900">{{ u.name || u.email }}</span>
              <UserBadges :role="u.role" :disabled="!!u.disabledAt" />
            </div>
            <p v-if="u.name" class="truncate text-xs text-slate-500">{{ u.email }}</p>
            <p class="mt-1 text-xs text-slate-400">Joined {{ formatDate(u.createdAt) }} · Last sign-in {{ formatDate(u.lastLoginAt) }}</p>
          </NuxtLink>
        </li>
      </ul>

      <!-- Table on desktop -->
      <div class="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:block">
        <table class="w-full text-left text-sm" data-test="users-table">
          <thead class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th class="px-4 py-3 font-medium">User</th>
              <th class="px-4 py-3 font-medium">Role</th>
              <th class="px-4 py-3 font-medium">Joined</th>
              <th class="px-4 py-3 font-medium">Last sign-in</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="u in data.users" :key="u.id" :data-test="`user-row-${u.id}`" class="hover:bg-slate-50">
              <td class="px-4 py-3">
                <NuxtLink :to="`/admin/users/${u.id}`" class="font-medium text-blue-700 hover:underline">{{ u.name || u.email }}</NuxtLink>
                <p v-if="u.name" class="text-xs text-slate-500">{{ u.email }}</p>
              </td>
              <td class="px-4 py-3"><UserBadges :role="u.role" :disabled="!!u.disabledAt" /></td>
              <td class="px-4 py-3 text-slate-600">{{ formatDate(u.createdAt) }}</td>
              <td class="px-4 py-3 text-slate-600">{{ formatDateTime(u.lastLoginAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <TablePager v-model:page="page" :page-size="data.pageSize" :total="data.total" :pending="pending" label="user" test-id="users" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { USER_ROLES, type UserRole } from '~/utils/user-roles'
import { apiErrorMessage, apiFieldErrors } from '~/utils/api-error'
import { formatDate, formatDateTime } from '~/utils/format-date'
import { validatePasswordPair, type PasswordField } from '~/utils/password-policy'
import { clampPage } from '~/utils/table-pages'

definePageMeta({ middleware: ['auth', 'admin'] })
useHead({ title: 'Users · Admin' })

interface UserRow {
  id: number
  email: string
  name: string | null
  role: UserRole
  createdAt: string
  lastLoginAt: string | null
  disabledAt: string | null
}
interface UsersResponse {
  users: UserRow[]
  page: number
  pageSize: number
  total: number
}

const USERS_KEY = 'admin-users'

const search = ref('')
// Debounced so typing doesn't send a request per keystroke.
const debouncedSearch = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { debouncedSearch.value = value.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
const roleFilter = ref<'' | UserRole>('')
const statusFilter = ref<'' | 'active' | 'disabled'>('')
const sort = ref<'joined' | 'lastLogin'>('joined')
const page = ref(1)

// Any filter change starts the list over at page 1.
watch([debouncedSearch, roleFilter, statusFilter, sort], () => { page.value = 1 })

const query = computed(() => ({
  page: page.value,
  q: debouncedSearch.value || undefined,
  role: roleFilter.value || undefined,
  status: statusFilter.value || undefined,
  sort: sort.value,
}))

const { data, pending, error, refresh } = useApiFetch<UsersResponse>('/api/admin/users', {
  key: USERS_KEY,
  server: false,
  query,
})

// Rows can leave the list (a user disabled under the Active filter); keep the page in range.
watch(data, (d) => {
  if (!d) return
  const clamped = clampPage(page.value, d.total, d.pageSize)
  if (clamped !== page.value) page.value = clamped
})

function roleLabel(role: UserRole): string {
  return role === 'admin' ? 'Admin' : 'User'
}

const newEmail = ref('')
const newName = ref('')
const newRole = ref<UserRole>('user')
const newPassword = ref('')
const newConfirmPassword = ref('')
const passwordErrors = ref<Partial<Record<PasswordField, string>>>({})
const addBusy = ref(false)
const addSuccess = ref('')
const addError = ref('')

async function addUser() {
  addSuccess.value = ''
  addError.value = ''
  passwordErrors.value = {}
  const email = newEmail.value.trim().toLowerCase()
  if (newPassword.value || newConfirmPassword.value) {
    const localErrors = validatePasswordPair(newPassword.value, newConfirmPassword.value, { email })
    if (Object.keys(localErrors).length) {
      passwordErrors.value = localErrors
      return
    }
  }
  addBusy.value = true
  try {
    await apiFetch<{ id: number }>('/api/admin/users', {
      method: 'POST',
      body: {
        email,
        name: newName.value.trim() || undefined,
        role: newRole.value,
        password: newPassword.value || undefined,
        confirmPassword: newConfirmPassword.value || undefined,
      },
    })
    addSuccess.value = `${email} added.`
    newEmail.value = ''
    newName.value = ''
    newRole.value = 'user'
    newPassword.value = ''
    newConfirmPassword.value = ''
    await refresh()
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<PasswordField | 'email' | 'name'>(err)
    passwordErrors.value = { password: fieldErrors.password, confirmPassword: fieldErrors.confirmPassword }
    addError.value = fieldErrors.email ?? fieldErrors.name ?? (fieldErrors.password || fieldErrors.confirmPassword ? '' : apiErrorMessage(err, 'Could not add the user.'))
  } finally {
    addBusy.value = false
  }
}
</script>
