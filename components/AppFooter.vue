<template>
  <footer class="mt-auto border-t-2 border-t-blue-600 bg-slate-50">
    <div class="mx-auto w-full max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8">
      <div class="flex flex-col items-center gap-2 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <p class="text-xs text-slate-600">
          <!-- REPLACE: your tagline -->
          {{ appName }} — Your tagline here
        </p>
        <nav class="flex flex-wrap justify-center gap-0.5 sm:justify-end" aria-label="Footer">
          <NuxtLink
            to="/"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            Home
          </NuxtLink>
          <NuxtLink
            to="/about"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            About
          </NuxtLink>
          <NuxtLink
            v-if="user"
            to="/account"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            Account
          </NuxtLink>
          <NuxtLink
            v-else-if="sessionKnown"
            to="/login"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            Sign in
          </NuxtLink>
          <!-- REPLACE: Add your actual privacy policy and terms pages, or remove these links -->
          <NuxtLink
            to="/privacy"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            Privacy
          </NuxtLink>
          <NuxtLink
            to="/terms"
            class="rounded-lg px-2 py-1.5 min-h-[44px] inline-flex items-center justify-center text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 touch-manipulation"
          >
            Terms
          </NuxtLink>
        </nav>
      </div>

      <div class="mt-2 flex flex-col items-center gap-1 sm:flex-row sm:justify-between">
        <p class="text-[11px] text-slate-500">
          <!-- REPLACE: add your company or legal name if it differs from the app name -->
          &copy; {{ year }} {{ appName }}. All rights reserved.
        </p>
        <div v-if="user" class="text-[11px] text-slate-400">
          Signed in as
          <span class="font-medium text-slate-500">{{ user.name || user.email }}</span>
          <span class="ml-1 rounded-full px-1.5 py-0.5" :class="roleBadgeClass">
            {{ user.role }}
          </span>
        </div>
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

const year = new Date().getFullYear()

// Same key as AppNav, so the page makes one session request, not two.
const { data, status } = useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })
const user = computed(() => data.value?.user ?? null)
const sessionKnown = computed(() => status.value === 'success' || status.value === 'error')

const { appName } = useRuntimeConfig().public

const roleBadgeClass = computed(() => (user.value?.role === 'admin' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'))
</script>
