// H3's createError({ message }) reaches the client as err.data.message; a handler that
// passes createError({ data }) nests one level deeper. Status-only failures (a bare 403 from
// requireAdmin) carry no message at all, which is why they get a sentence here rather than
// falling through to the caller's generic text.

interface FetchErrorShape {
  statusCode?: number
  statusMessage?: string
  data?: { message?: string; statusMessage?: string; data?: { message?: string } }
}

const STATUS_SENTENCE: Record<number, string> = {
  401: 'Your session expired. Sign in again, then retry.',
  403: 'You do not have permission to do this.',
  404: 'That record no longer exists. Reload the page and try again.',
  409: 'Someone else changed this record first. Reload the page and try again.',
  429: 'Too many attempts. Wait a moment and try again.',
}

// "Page not found: /api/..." is Nitro's route-miss message. It leaks an internal path and
// tells the user nothing, so it falls through to the 404 sentence like any other useless text.
const USELESS_MESSAGE = /^(FetchError|Internal Server Error|Page not found|\[\w+\])/i

// The bare HTTP reason phrases our own auth helpers throw as createError messages. They
// restate the status code and nothing more, so letting them through would show the user
// the word "Forbidden" instead of the STATUS_SENTENCE explaining what to do about it.
const STATUS_BOILERPLATE = /^(Forbidden|Unauthorized)$/i

// Per-field validation errors from createError({ data: { errors } }). Reads both nesting
// levels for the same reason as above: whether `errors` lands at err.data.errors or
// err.data.data.errors depends on whether the handler also passed a message.
export function apiFieldErrors<K extends string>(err: unknown): Partial<Record<K, string>> {
  const e = err as { data?: { errors?: unknown; data?: { errors?: unknown } } } | null
  const errors = e?.data?.data?.errors ?? e?.data?.errors
  if (!errors || typeof errors !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
    if (typeof value === 'string') out[key] = value
  }
  return out as Partial<Record<K, string>>
}

// Machine-readable failure code from createError({ data: { code } }), for the cases where
// the UI needs to do more than print the message — e.g. render a support link beside it.
// Both nesting levels, same reason as apiFieldErrors.
export function apiErrorCode(err: unknown): string | null {
  const e = err as { data?: { code?: unknown; data?: { code?: unknown } } } | null
  const code = e?.data?.data?.code ?? e?.data?.code
  return typeof code === 'string' ? code : null
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as FetchErrorShape | null
  const message = e?.data?.message ?? e?.data?.data?.message ?? e?.data?.statusMessage ?? e?.statusMessage
  if (
    typeof message === 'string'
    && message.trim()
    && !USELESS_MESSAGE.test(message.trim())
    && !STATUS_BOILERPLATE.test(message.trim())
  ) return message.trim()

  const status = e?.statusCode
  if (status != null && STATUS_SENTENCE[status]) return STATUS_SENTENCE[status]
  return fallback
}
