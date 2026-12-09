// Runs once per Jest test file (setupFiles). Retries a fetch exactly once when it died on a
// stale kept-alive socket: Jest runs in-band in one Node process, so undici's connection pool
// survives across suite boundaries, and while ts-jest compiles the next suite workerd closes
// the idle socket — the suite's first request then fails with "SocketError: other side closed"
// before it ever reached the server. One retry on that exact signature opens a fresh
// connection; every other failure (including a genuinely dead server, ECONNREFUSED) is
// rethrown untouched.
const realFetch = globalThis.fetch

function isStaleConnectionError(e: unknown): boolean {
  const cause = (e as { cause?: { code?: string; message?: string } } | null)?.cause
  if (!cause) return false
  return (
    cause.code === 'UND_ERR_SOCKET' ||
    cause.code === 'ECONNRESET' ||
    cause.code === 'EPIPE' ||
    /other side closed/i.test(cause.message ?? '')
  )
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  try {
    return await realFetch(input, init)
  } catch (e: unknown) {
    if (!isStaleConnectionError(e)) throw e
    return realFetch(input, init)
  }
}) as typeof fetch

export {}
