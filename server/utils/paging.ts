// Offset paging for admin list endpoints, shared so every list reports its window the same way.
// The page SIZE is a request parameter rather than a constant (an export may pull a bigger window
// of the same query), and a cap keeps a single D1 read bounded no matter what a caller asks for.
export interface Paging {
  page: number
  pageSize: number
  offset: number
}

export function parsePaging(
  query: Record<string, unknown>,
  opts: { defaultSize: number; maxSize?: number } = { defaultSize: 25 },
): Paging {
  const maxSize = opts.maxSize ?? 200
  const page = Math.max(1, Math.floor(Number(query.page) || 1))
  const requested = Math.floor(Number(query.pageSize) || opts.defaultSize)
  const pageSize = Math.min(maxSize, Math.max(1, requested))
  return { page, pageSize, offset: (page - 1) * pageSize }
}
