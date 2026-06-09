// Admin role gate. Use after auth middleware:
//   definePageMeta({ middleware: ['auth', 'admin'] })
//
// Reads the session cached by auth.ts — no extra network request.
export default defineNuxtRouteMiddleware(async () => {
  const { data } = await useFetch<{
    user: { id: number; email: string; name: string | null; role: string } | null
  }>('/api/auth/session', { key: 'app-nav-session' })

  const user = data.value?.user
  if (!user) return navigateTo('/login')
  if (user.role !== 'admin') return navigateTo('/')
})
