// Queries the /admin/database page itself issues that read whole tables on purpose. They are
// left out of its Queries lists and Health findings: an admin opening the page would otherwise
// see the page's own row counts reported as a missing index. Matched on query text because
// D1 analytics groups by statement text and carries no caller tag.
// Each pattern runs against normalizeQuery() output; keep it in step with the file named.
export const DATABASE_PAGE_QUERIES: { source: string; pattern: RegExp }[] = [
  // "Scan tables" counts every row of every table.
  { source: 'server/utils/db-introspection.ts scanTableRows', pattern: /^select count\(\*\) as c from [a-z_][a-z0-9_]*$/ },
]

// Real application queries someone has reviewed and decided to leave scanning. Two reasons
// qualify, and nothing else does: the read IS the computation (an exact count of every live row
// cannot read fewer rows, whatever the index), or narrowing it would cost correctness.
//
// Not the same thing as DATABASE_PAGE_QUERIES above. Those are the page describing itself and are
// dropped outright; an exempt query is real traffic that belongs in the Queries lists, where it
// shows with an Exempt chip. Only its Health warning is held back, and /admin/database's
// "Show N reviewed scans" switch brings that back.
//
// An exemption lives here, in code, rather than in a settings row an admin can click: silencing a
// finding should be a reviewed change with its reasoning beside it. `measured` records what the
// query cost when the decision was taken — a query that has since grown well past it is a new
// decision to make, not this one.
export interface ExemptQuery {
  source: string
  reason: string
  measured: string
  pattern: RegExp
}

// Empty to start. Add an entry when you review a scanning query and decide to keep it, e.g.:
//   {
//     source: 'server/api/admin/users/index.get.ts — the pager total, name search',
//     reason: 'A contains match has nothing to seek, and the total must share the list\'s WHERE.',
//     measured: '12,000 rows per call over 40 calls (7 days to <date>)',
//     pattern: /^select count\(\*\) from users where /,
//   },
export const EXEMPT_QUERIES: ExemptQuery[] = []

function normalizeQuery(query: string): string {
  return query.replace(/["`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

export function isDatabasePageQuery(query: string): boolean {
  const q = normalizeQuery(query)
  return DATABASE_PAGE_QUERIES.some((d) => d.pattern.test(q))
}

export function exemptQuery(query: string): ExemptQuery | null {
  const q = normalizeQuery(query)
  return EXEMPT_QUERIES.find((e) => e.pattern.test(q)) ?? null
}
