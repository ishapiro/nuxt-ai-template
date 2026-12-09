import type { UserRole } from '~/utils/user-roles'

// The shape of GET /api/auth/session, shared by AppNav, the auth middleware and every page that
// reads the signed-in user. All of them use the one cache key 'app-nav-session', so a
// navigation reuses the cached session instead of fetching it again.
export interface SessionUser {
  id: number
  email: string
  name: string | null
  role: UserRole
  hasPassword: boolean
  canResetPassword: boolean
}

export interface SessionResponse {
  user: SessionUser | null
}

export const SESSION_KEY = 'app-nav-session'
