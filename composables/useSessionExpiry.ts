// Module-level, not useState: apiFetch reports a 401 from click handlers after an await, where the
// Nuxt app context is gone. Client-only, so no state is shared between SSR requests.
let unauthorizedHandler: (() => void) | null = null

export function onSessionUnauthorized(handler: () => void): void {
  unauthorizedHandler = handler
}

export function noteUnauthorized(status: number): void {
  if (import.meta.client && status === 401) unauthorizedHandler?.()
}
