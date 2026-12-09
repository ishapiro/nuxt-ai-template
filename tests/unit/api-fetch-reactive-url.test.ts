import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// A source scan, because the failure mode has no error to assert on and the composable needs a
// Nuxt runtime to execute. `useApiFetch` makes `key` mandatory, and a pinned key is exactly what
// stops Nuxt from reacting to a ref/getter URL: `useFetch` folds the request into its
// AUTO-generated key and watches `[...watchSources, _fetchOptions]` — never `_request` itself.
// So a reactive URL under a constant key fetches once and then renders the first URL's data
// forever, silently (the source tabs on /admin/errors are the page that depends on this). The
// behaviour itself is covered end to end by tests/e2e/admin-errors.spec.ts.
const SOURCE = readFileSync(join(process.cwd(), 'composables/useApi.ts'), 'utf8')

describe('useApiFetch reactive URL', () => {
  it('watches the resolved URL so a ref/getter request refetches', () => {
    expect(SOURCE).toContain('const requestUrl = computed(() => toValue(url))')
    expect(SOURCE).toContain("watch: [...(opts.watch ?? []), requestUrl]")
  })

  // A plain string URL can never change, and `watch: false` is the caller saying "I refresh this
  // myself" — neither may gain a watcher, or an explicitly manual fetch starts re-running.
  it('adds no watcher to a static URL or an opted-out call', () => {
    expect(SOURCE).toContain("if (typeof url === 'string' || opts.watch === false) return raw(url, opts)")
  })

  // The caller's own watch sources have to survive: dropping them would turn a page that watches
  // a filter ref into one that only reacts to its URL.
  it('keeps the caller\'s own watch sources', () => {
    expect(SOURCE).toContain('...(opts.watch ?? [])')
  })
})
