import { SESSION_KEY, type SessionResponse } from '~/utils/session-user'

// Admin role gate. Use after auth middleware:
//   definePageMeta({ middleware: ['auth', 'admin'] })
//
// Reads the session cached by auth.ts — no extra network request. This only hides the page:
// every admin API route enforces the role itself with requireAdmin().
export default defineNuxtRouteMiddleware(async () => {
  const { data } = await useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY })

  const user = data.value?.user
  if (!user) return navigateTo('/login')
  if (user.role !== 'admin') return navigateTo('/')
})
