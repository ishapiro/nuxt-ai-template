import { onSessionUnauthorized } from '~/composables/useSessionExpiry'
import { SESSION_KEY } from '~/utils/session-user'

// Rolling login (server/utils/session.ts) renews the cookie on a request the BROWSER makes; a
// server-rendered page checks the session inside the Worker, and a cookie set there never reaches
// the browser. So the browser re-checks the session itself: every 12 hours of use (which renews
// it), and whenever a tab left open comes back or an API call answers 401 — a login that lapsed
// meanwhile then leaves a protected page for /login instead of failing every action on it.
// Keep in step with AUTH_INDICATOR_COOKIE in server/utils/session.ts.
const AUTH_INDICATOR_COOKIE = 'app_authed'
const LAST_CHECK_KEY = 'session-checked-at'
const CHECK_EVERY_MS = 12 * 60 * 60 * 1000

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  let running = false

  const hasIndicator = (): boolean => document.cookie.split('; ').includes(`${AUTH_INDICATOR_COOKIE}=1`)
  const signedIn = (): boolean =>
    !!nuxtApp.runWithContext(() => useNuxtData<{ user: unknown } | null>(SESSION_KEY).data.value?.user)

  function checkDue(): boolean {
    const last = Number(localStorage.getItem(LAST_CHECK_KEY) ?? 0)
    return Date.now() - last >= CHECK_EVERY_MS
  }

  function requiresAuth(): boolean {
    const middleware = router.currentRoute.value.meta.middleware
    return Array.isArray(middleware) ? middleware.includes('auth') : middleware === 'auth'
  }

  async function check(): Promise<void> {
    const hadUser = signedIn()
    if (running || (!hadUser && !hasIndicator())) return
    running = true
    try {
      await nuxtApp.runWithContext(() => refreshNuxtData(SESSION_KEY))
      localStorage.setItem(LAST_CHECK_KEY, String(Date.now()))
      if (hadUser && !signedIn() && requiresAuth()) {
        const target = router.currentRoute.value.fullPath
        await nuxtApp.runWithContext(() => navigateTo('/login?redirect=' + encodeURIComponent(target)))
      }
    } finally {
      running = false
    }
  }

  onSessionUnauthorized(() => { void check() })

  nuxtApp.hook('app:mounted', () => {
    if (hasIndicator() && checkDue()) void check()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if ((signedIn() && !hasIndicator()) || checkDue()) void check()
  })
})
