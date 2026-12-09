// Resolves an offset/limit window for public list endpoints. Infinite scroll drives loads by an
// explicit `offset`/`limit` (the first-screen chunk is often smaller than later ones, so
// page-number math doesn't hold); without them it falls back to `page`/`pageSize`.
// `limit` is capped at 50.
export function resolvePaging(
  query: Record<string, unknown>,
  defaultLimit: number,
): { offset: number; limit: number } {
  const rawLimit = Number(query.limit) > 0
    ? Number(query.limit)
    : Number(query.pageSize) > 0
      ? Number(query.pageSize)
      : defaultLimit
  const limit = Math.min(Math.floor(rawLimit), 50)

  const hasOffset = query.offset !== undefined && Number.isFinite(Number(query.offset)) && Number(query.offset) >= 0
  const page = Number(query.page) > 0 ? Math.floor(Number(query.page)) : 1
  const offset = hasOffset ? Math.floor(Number(query.offset)) : (page - 1) * limit

  return { offset, limit }
}
