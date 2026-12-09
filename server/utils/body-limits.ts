// Keeps a multi-megabyte POST from being parsed at all. Per-field length checks in each handler
// are what bound what gets stored.
export const MAX_BODY_BYTES = 64 * 1024

// Routes that legitimately exceed the cap: signed provider webhooks and the admin area (add
// upload routes here when you build them, with their own cap). Both are authenticated.
export const BODY_LIMIT_EXEMPT_PREFIXES = ['/api/admin/', '/api/webhooks/']

export function bodyLimitFor(method: string, path: string): number | null {
  if (!path.startsWith('/api/') || BODY_LIMIT_EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))) return null
  return MAX_BODY_BYTES
}
