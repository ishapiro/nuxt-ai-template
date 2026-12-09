<template>
  <div class="mx-auto max-w-wide py-16 px-4">
    <!-- REPLACE: Replace this entire page with your app's home/landing page content -->
    <div class="text-center">
      <p class="text-xs font-semibold uppercase tracking-widest text-blue-600">
        <!-- REPLACE: Your tagline or category -->
        Your Tagline Here
      </p>
      <h1 class="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
        <!-- REPLACE: Your app's headline -->
        Welcome to {{ appName }}
      </h1>
      <p class="mx-auto mt-6 max-w-reading text-lg text-slate-600 leading-relaxed">
        <!-- REPLACE: Your app's value proposition -->
        This is a placeholder home page. Replace this content with your app's unique value
        proposition and call to action.
      </p>
      <div class="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
        <NuxtLink
          :to="user ? '/account' : '/login'"
          data-test="home-cta"
          class="inline-flex min-h-[44px] touch-manipulation items-center justify-center rounded-xl bg-blue-600 px-8 py-3 text-base font-medium text-white hover:bg-blue-700 active:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          {{ user ? 'Go to my account' : sessionKnown ? 'Sign in' : 'Get started' }}
        </NuxtLink>
        <NuxtLink
          to="/about"
          class="inline-flex min-h-[44px] touch-manipulation items-center justify-center rounded-xl border border-slate-300 bg-white px-8 py-3 text-base font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
        >
          Learn more
        </NuxtLink>
      </div>
    </div>

    <!-- REPLACE: Add your actual feature highlights or content sections below -->
    <div class="mt-24 grid gap-8 sm:grid-cols-3">
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 text-xl font-bold">
          1
        </div>
        <h3 class="mt-4 text-base font-semibold text-slate-900">Feature One</h3>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">
          Replace this with a description of your first key feature or benefit.
        </p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 text-xl font-bold">
          2
        </div>
        <h3 class="mt-4 text-base font-semibold text-slate-900">Feature Two</h3>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">
          Replace this with a description of your second key feature or benefit.
        </p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 text-xl font-bold">
          3
        </div>
        <h3 class="mt-4 text-base font-semibold text-slate-900">Feature Three</h3>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">
          Replace this with a description of your third key feature or benefit.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

const { appName } = useRuntimeConfig().public

// Fetched on the client only, so until the answer is in the button stays neutral instead of
// flashing "Sign in" at someone who is signed in.
const { data, status } = useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })
const user = computed(() => data.value?.user ?? null)
const sessionKnown = computed(() => status.value === 'success' || status.value === 'error')
</script>
