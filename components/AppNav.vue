<template>
  <header
    ref="navRoot"
    class="sticky top-0 z-40 border-b border-t-[3px] border-slate-200 border-t-blue-600 bg-white/95 shadow-sm backdrop-blur"
  >
    <div class="mx-auto flex h-16 min-h-[64px] w-full max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-8">
      <!-- REPLACE: the logo mark. The name comes from APP_NAME in nuxt.config.ts. -->
      <NuxtLink to="/" class="flex min-h-[44px] items-center gap-2 font-semibold text-slate-800" data-test="nav-home">
        <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">{{ appName.charAt(0) }}</span>
        <span class="text-lg font-semibold text-blue-700">{{ appName }}</span>
      </NuxtLink>

      <!-- Desktop nav -->
      <nav class="hidden items-center gap-2 md:flex" aria-label="Main">
        <NuxtLink
          v-for="link in LINKS"
          :key="link.to"
          :to="link.to"
          class="inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          active-class="text-slate-900"
        >{{ link.label }}</NuxtLink>
        <NuxtLink
          v-if="user?.role === 'admin'"
          to="/admin"
          data-test="nav-admin"
          class="inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >Admin</NuxtLink>

        <!-- Account menu -->
        <div v-if="user" class="relative">
          <button
            type="button"
            data-test="nav-account-button"
            class="inline-flex min-h-[44px] touch-manipulation items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
            :aria-expanded="accountOpen"
            aria-haspopup="menu"
            @click="accountOpen = !accountOpen"
          >
            <span class="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">{{ initial }}</span>
            <span class="max-w-[12rem] truncate">{{ user.name || user.email }}</span>
            <svg class="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          <div
            v-show="accountOpen"
            data-test="nav-account-menu"
            class="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
          >
            <p class="truncate px-3 py-2 text-xs text-slate-500">{{ user.email }}</p>
            <NuxtLink
              to="/account"
              data-test="nav-account-link"
              class="flex min-h-[44px] items-center rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-100"
            >My account</NuxtLink>
            <a
              href="/api/auth/logout"
              data-test="nav-sign-out"
              class="flex min-h-[44px] items-center rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-100"
            >Sign out</a>
          </div>
        </div>

        <NuxtLink
          v-else-if="sessionKnown"
          to="/login"
          data-test="nav-sign-in"
          class="ml-2 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >Sign in</NuxtLink>
      </nav>

      <!-- Mobile: hamburger -->
      <button
        type="button"
        data-test="nav-mobile-toggle"
        class="flex h-11 min-h-[44px] w-11 min-w-[44px] touch-manipulation items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 active:bg-slate-200 md:hidden"
        :aria-label="mobileOpen ? 'Close menu' : 'Open menu'"
        :aria-expanded="mobileOpen"
        @click="mobileOpen = !mobileOpen"
      >
        <svg v-if="!mobileOpen" class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <svg v-else class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Mobile menu -->
    <div v-show="mobileOpen" class="bg-white/95 px-4 pb-4 pt-1 sm:px-6 md:hidden" data-test="nav-mobile-menu">
      <nav class="flex flex-col gap-0.5 rounded-lg border border-slate-200 bg-white p-2 shadow-lg" aria-label="Main">
        <NuxtLink
          v-for="link in LINKS"
          :key="link.to"
          :to="link.to"
          class="flex min-h-[44px] touch-manipulation items-center rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200"
        >{{ link.label }}</NuxtLink>

        <template v-if="user">
          <div class="my-1 border-t border-slate-100" />
          <p class="truncate px-4 py-2 text-xs text-slate-400">Signed in as {{ user.name || user.email }}</p>
          <NuxtLink
            v-if="user.role === 'admin'"
            to="/admin"
            class="flex min-h-[44px] touch-manipulation items-center rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200"
          >Admin</NuxtLink>
          <NuxtLink
            to="/account"
            data-test="nav-mobile-account"
            class="flex min-h-[44px] touch-manipulation items-center rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200"
          >My account</NuxtLink>
          <a
            href="/api/auth/logout"
            class="flex min-h-[44px] touch-manipulation items-center rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200"
          >Sign out</a>
        </template>

        <NuxtLink
          v-else-if="sessionKnown"
          to="/login"
          data-test="nav-mobile-sign-in"
          class="mt-1 inline-flex min-h-[44px] touch-manipulation items-center justify-center rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-blue-700 active:bg-blue-800"
        >Sign in</NuxtLink>
      </nav>
    </div>
  </header>
</template>

<script setup lang="ts">
import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

// REPLACE: your app's top-level pages.
const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
]

const mobileOpen = ref(false)
const accountOpen = ref(false)
const navRoot = ref<HTMLElement | null>(null)

const { appName } = useRuntimeConfig().public

// Client-only (see CLAUDE.md → server: false), so the request has not even started during SSR
// and hydration: status is 'idle', then 'pending'. Sign in is shown only once the answer is in,
// so a signed-in visitor never sees it flash.
const { data, status } = useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })
const user = computed(() => data.value?.user ?? null)
const sessionKnown = computed(() => status.value === 'success' || status.value === 'error')
const initial = computed(() => (user.value?.name || user.value?.email || '?').charAt(0).toUpperCase())

// Any navigation — a link in either menu, the back button — closes both menus.
const route = useRoute()
watch(() => route.fullPath, () => {
  mobileOpen.value = false
  accountOpen.value = false
})

function closeOnOutsideClick(event: MouseEvent) {
  const target = event.target as Node | null
  if (target && navRoot.value?.contains(target)) return
  mobileOpen.value = false
  accountOpen.value = false
}

// Focus goes back to the button that opened the menu, or a keyboard user is left nowhere.
function closeOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  const opener = accountOpen.value ? '[data-test="nav-account-button"]' : mobileOpen.value ? '[data-test="nav-mobile-toggle"]' : null
  mobileOpen.value = false
  accountOpen.value = false
  if (opener) navRoot.value?.querySelector<HTMLElement>(opener)?.focus()
}

onMounted(() => {
  document.addEventListener('click', closeOnOutsideClick, true)
  document.addEventListener('keydown', closeOnEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeOnOutsideClick, true)
  document.removeEventListener('keydown', closeOnEscape)
})
</script>
