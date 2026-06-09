// Non-global auth middleware. Pages opt in with:
//   definePageMeta({ middleware: ['auth'] })
//
// Use the same cache key as AppNav so client-side navigations reuse the cached
// session instead of making a redundant network request.
export default defineNuxtRouteMiddleware(async (to) => {
  const { data } = await useFetch<{
    user: { id: number; email: string; name: string | null; role: string } | null
  }>('/api/auth/session', { key: 'app-nav-session' })

  if (!data.value?.user) {
    return navigateTo('/login?redirect=' + encodeURIComponent(to.fullPath))
  }
})
