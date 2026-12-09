import { bodyLimitFor } from '~/server/utils/body-limits'

const PAYLOAD_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Rejects an oversized request before its handler parses it. Limits: server/utils/body-limits.ts.
export default defineEventHandler(async (event) => {
  const limit = bodyLimitFor(event.method, getRequestURL(event).pathname)
  if (limit === null) return

  const header = getRequestHeader(event, 'content-length')
  let length = header !== undefined && /^\d+$/.test(header) ? Number(header) : null
  // A chunked or mislabelled request has no usable Content-Length. Nitro's Workers entry has
  // already buffered the body, so measuring it costs nothing, and h3 hands the same buffer to the handler.
  if (length === null) {
    length = PAYLOAD_METHODS.has(event.method) ? (await readRawBody(event, false))?.byteLength ?? 0 : 0
  }
  if (length > limit) {
    throw createError({ statusCode: 413, message: 'Request body too large' })
  }
})
