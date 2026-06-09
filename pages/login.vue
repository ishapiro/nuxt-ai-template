<template>
  <div class="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
    <div class="w-full max-w-sm">
      <div class="rounded-2xl border border-slate-200 border-t-4 border-t-blue-600 bg-white p-8 shadow-sm">
        <div class="text-center">
          <!-- REPLACE: Update heading and sub-text for your app -->
          <h1 class="text-2xl font-bold text-slate-900">Sign in</h1>
          <p class="mt-2 text-sm text-slate-500">
            Use your Google account to continue
          </p>
        </div>

        <div class="mt-8">
          <a
            :href="googleAuthHref"
            class="inline-flex w-full items-center justify-center gap-3 rounded-xl bg-blue-600 px-6 py-3 text-base font-medium text-white hover:bg-blue-700 active:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
          >
            <svg class="h-5 w-5 shrink-0" viewBox="0 0 48 48" fill="none">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            Continue with Google
          </a>
        </div>

        <div v-if="errorMessage" class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {{ errorMessage }}
        </div>

        <p class="mt-6 text-center text-xs text-slate-400">
          <!-- REPLACE: Link to your actual terms and privacy pages -->
          By signing in you agree to our
          <NuxtLink to="/terms" class="underline hover:text-slate-600">Terms</NuxtLink>
          and
          <NuxtLink to="/privacy" class="underline hover:text-slate-600">Privacy Policy</NuxtLink>.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()

const redirectParam = computed(() => {
  const r = route.query.redirect as string | undefined
  return r && r.startsWith('/') ? r : '/'
})

const googleAuthHref = computed(() =>
  `/api/auth/google?redirect=${encodeURIComponent(redirectParam.value)}`,
)

const errorMessages: Record<string, string> = {
  no_code: 'Google did not return an authorization code. Please try again.',
  token_exchange_failed: 'Could not complete sign-in with Google. Please try again.',
  userinfo_failed: 'Could not retrieve your Google profile. Please try again.',
  missing_profile: 'Your Google account is missing required information.',
  access_denied: 'Sign-in was cancelled. Please try again.',
}

const errorMessage = computed(() => {
  const error = route.query.error as string | undefined
  if (!error) return null
  return errorMessages[error] ?? 'Sign-in failed. Please try again.'
})
</script>
