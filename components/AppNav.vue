<template>
  <header
    ref="navRoot"
    class="sticky top-0 z-40 border-t-[3px] border-t-blue-600 border-b border-slate-200 bg-white/95 backdrop-blur shadow-sm"
  >
    <div class="mx-auto flex h-16 min-h-[64px] w-full max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-8">

      <!-- Logo + App name -->
      <!-- REPLACE: Update the logo src and "App Name" text -->
      <NuxtLink to="/" class="flex items-center gap-2 font-semibold text-slate-800">
        <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
          A
        </span>
        <span class="text-lg font-semibold text-blue-700">App Name</span>
      </NuxtLink>

      <!-- Desktop nav -->
      <nav class="hidden items-center gap-6 md:flex" aria-label="Main">
        <NuxtLink
          to="/"
          class="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          Home
        </NuxtLink>
        <NuxtLink
          to="/about"
          class="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          About
        </NuxtLink>

        <!-- Authenticated state -->
        <template v-if="user">
          <span class="text-sm text-slate-500">{{ user.name || user.email }}</span>
          <NuxtLink
            v-if="user.role === 'admin'"
            to="/admin"
            class="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Admin
          </NuxtLink>
          <a
            href="/api/auth/logout"
            class="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Sign out
          </a>
        </template>

        <!-- Unauthenticated state -->
        <NuxtLink
          v-else
          to="/login"
          class="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Sign in
        </NuxtLink>
      </nav>

      <!-- Mobile: hamburger button (min 44px touch target) -->
      <button
        type="button"
        class="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 active:bg-slate-200 md:hidden touch-manipulation"
        aria-label="Open menu"
        :aria-expanded="mobileOpen"
        @click="mobileOpen = !mobileOpen"
      >
        <svg v-if="!mobileOpen" class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <svg v-else class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Mobile menu -->
    <div
      v-show="mobileOpen"
      class="md:hidden bg-white/95 pb-4 pt-1 px-4 sm:px-6"
      role="dialog"
      aria-label="Mobile menu"
    >
      <nav
        class="rounded-lg border border-slate-200 bg-white p-2 shadow-lg flex flex-col gap-0.5"
        aria-label="Main"
      >
        <NuxtLink
          to="/"
          class="rounded-lg px-4 py-3 min-h-[44px] flex items-center text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 touch-manipulation"
          @click="mobileOpen = false"
        >
          Home
        </NuxtLink>
        <NuxtLink
          to="/about"
          class="rounded-lg px-4 py-3 min-h-[44px] flex items-center text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 touch-manipulation"
          @click="mobileOpen = false"
        >
          About
        </NuxtLink>

        <template v-if="user">
          <div class="my-1 border-t border-slate-100" />
          <div class="px-4 py-2 text-xs text-slate-400">
            Signed in as {{ user.name || user.email }}
          </div>
          <NuxtLink
            v-if="user.role === 'admin'"
            to="/admin"
            class="rounded-lg px-4 py-3 min-h-[44px] flex items-center text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 touch-manipulation"
            @click="mobileOpen = false"
          >
            Admin
          </NuxtLink>
          <a
            href="/api/auth/logout"
            class="rounded-lg px-4 py-3 min-h-[44px] flex items-center text-sm font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 touch-manipulation"
            @click="mobileOpen = false"
          >
            Sign out
          </a>
        </template>

        <NuxtLink
          v-else
          to="/login"
          class="mt-1 rounded-lg px-4 py-3 min-h-[44px] inline-flex items-center justify-center text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 touch-manipulation"
          @click="mobileOpen = false"
        >
          Sign in
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<script setup lang="ts">
const mobileOpen = ref(false)
const navRoot = ref<HTMLElement | null>(null)

const { data } = await useFetch<{
  user: { id: number; email: string; name: string | null; role: string } | null
}>('/api/auth/session', { key: 'app-nav-session' })

const user = computed(() => data.value?.user ?? null)

// Close mobile menu on outside click
if (import.meta.client) {
  const handleDocumentClick = (event: MouseEvent) => {
    if (!mobileOpen.value) return
    const root = navRoot.value
    if (!root) return
    const target = event.target as Node | null
    if (target && root.contains(target)) return
    mobileOpen.value = false
  }

  onMounted(() => document.addEventListener('click', handleDocumentClick, true))
  onBeforeUnmount(() => document.removeEventListener('click', handleDocumentClick, true))
}
</script>
