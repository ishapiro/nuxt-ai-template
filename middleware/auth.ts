import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

// Non-global auth middleware. Pages opt in with:
//   definePageMeta({ middleware: ['auth'] })
//
// Shares AppNav's cache key so client-side navigations reuse the cached session instead of
// making a redundant network request.
export default defineNuxtRouteMiddleware(async (to) => {
  const { data } = await useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY })

  if (!data.value?.user) {
    return navigateTo('/login?redirect=' + encodeURIComponent(to.fullPath))
  }
})
