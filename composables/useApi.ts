// The single client-side entry point for calling this app's own API.
//
// WHY THIS EXISTS — do not bypass it with a bare $fetch/useFetch in app code.
//
// Nitro generates `.nuxt/types/nitro-routes.d.ts`, which merges one key per API route
// into nitropack's `InternalApi`. Every typed
// $fetch/useFetch call resolves its request through `MatchedRoutes<Route>`
// (node_modules/nitropack/dist/types/index.d.ts:163), a conditional type that scores the
// URL against every one of those keys, segment by segment. Two shapes push that past
// TypeScript's per-expression instantiation ceiling (TS2589, "Type instantiation is
// excessively deep and possibly infinite"):
//
//   (a) an interpolated URL — `/api/x/${id}` infers the request type as a *template
//       literal*, a fresh uncached instantiation of the full route match every time;
//   (b) an explicit response generic alongside `query`/`method` — the options type
//       `NitroFetchOptions<R, M>` then instantiates `AvailableRouterMethod<R>` across the
//       union instead of short-circuiting on a route literal.
//
// The ceiling is per-expression but instantiation results are cached program-wide, which
// is why the error migrates between files as components are added or renamed. Because
// both wrappers below declare `url: string`, the URL's literal type is never inferred
// into a type parameter, so no route-union conditional is instantiated at the call site
// at all.
//
// This file names none of the route-aware types either — both wrappers call through an
// untyped alias, and the options type is assembled rather than `Pick`ed from
// `UseFetchOptions`. See `UseApiFetchOptions` for the separate, non-route reason that last
// one is mandatory. Net: the project holds zero `MatchedRoutes` instantiations, so the cost
// does not scale with route count.
//
// The trade: route-response inference is gone. You MUST supply the response type as `T`.
// In the project this came from the error appeared at ~150 routes and moved between files on
// every change; adopting the wrapper from the first route means it never appears.
// See doc/architecture.md → Client API calls.

import { computed, toValue } from 'vue'
import type { FetchOptions, FetchError, ResponseType } from 'ofetch'
import type { MaybeRef, MaybeRefOrGetter, Ref } from 'vue'
import type { AsyncData, AsyncDataOptions } from '#app'
import { noteUnauthorized } from '~/composables/useSessionExpiry'

/** Methods this app's API uses. Deliberately not derived from `InternalApi`. */
export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Imperative-call options: ofetch's own options with `method` narrowed. No contact with
 * `InternalApi`, so this resolves once and costs nothing per call site.
 */
export type ApiFetchOptions = Omit<FetchOptions<'json'>, 'method'> & { method?: ApiMethod }

/**
 * Imperative API call. `T` is the response body — always pass it.
 *
 *   const res = await apiFetch<{ user: AdminUser }>(`/api/admin/users/${id}`)
 *   await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' })
 *
 * Errors are ofetch's `FetchError`, unchanged — `apiErrorMessage()` still applies.
 */
export async function apiFetch<T = unknown>(url: string, opts?: ApiFetchOptions): Promise<T> {
  // Read $fetch inside the call, not at module scope: Nuxt replaces globalThis.$fetch
  // during app init, after this module is evaluated. The assertion bridges nitropack's
  // route-aware `$Fetch` declaration to the plain ofetch instance that exists at runtime.
  const raw = $fetch as unknown as (u: string, o?: ApiFetchOptions) => Promise<unknown>
  const onResponseError = [
    ({ response }: { response: Response }) => noteUnauthorized(response.status),
    ...(opts?.onResponseError ? [opts.onResponseError].flat() : []),
  ]
  return await raw(url, { ...opts, onResponseError } as ApiFetchOptions) as T
}

/**
 * A getter or ref re-runs the fetch when it changes — but only because `useApiFetch` watches
 * the resolved URL itself; plain `useFetch` does not (see the watch note on the wrapper).
 * Pinned to `string` here, so it costs nothing.
 */
export type ApiUrl = string | Ref<string> | (() => string)

/**
 * `key` is required: routing every call through one internal `useFetch` site collapses
 * Nuxt's per-call-site auto-key seed to a single value, so an omitted key would only be
 * disambiguated by the URL and options hash.
 *
 * Prefer a plain string — a getter key silently breaks `clearNuxtData`. `MaybeRefOrGetter`
 * is accepted for the rare page that must key off a reactive value.
 *
 * `transform` and `getCachedData` are deliberately absent — no caller needs them.
 *
 * Assembled from `AsyncDataOptions` plus ofetch's own `FetchOptions` rather than `Pick`ed from
 * `UseFetchOptions`, which cannot be named here at any cost: it inherits
 * `ComputedOptions<NitroFetchOptions<…>>`, and `ComputedOptions<T>` recurses through every
 * property type. `FetchOptions['body']` includes `Record<string, any>`, so the recursion reaches
 * `ComputedOptions<any>` — which expands to itself forever. `Pick` has to resolve its source, so
 * merely referencing `UseFetchOptions` blew the ceiling (TS2589) whatever type arguments were
 * pinned. Both halves below are plain interfaces with no `InternalApi` and no recursion.
 *
 * The reactive wrapper is kept per key: `query` is often passed as a `computed()`, which is
 * what `ComputedOptions` allows. `MaybeRef`, not `MaybeRefOrGetter` — Nuxt
 * unwraps a value or a ref here but never calls a getter, so accepting one would type-check a
 * call that silently sends the function itself.
 */
type ApiFetchSideOptions = FetchOptions<ResponseType>

export type UseApiFetchOptions<T> =
  Pick<AsyncDataOptions<T>, 'server' | 'lazy' | 'immediate' | 'dedupe' | 'deep'>
  & { [K in 'query' | 'params' | 'body' | 'headers']?: MaybeRef<ApiFetchSideOptions[K]> }
  & {
    key: MaybeRefOrGetter<string>
    method?: ApiMethod
    responseType?: ResponseType
    watch?: AsyncDataOptions<T>['watch'] | false
  }

/**
 * Reactive/SSR API call. A pass-through to Nuxt's `useFetch`, so `data`/`pending`/
 * `status`/`error`/`refresh`/`execute`, the SSR payload written under `key`, the
 * `useRequestFetch()` cookie forwarding done for same-origin server-side requests, and
 * `server: false` all behave exactly as before.
 *
 * Supplying `default` narrows `data` from `T | undefined` to `T`, as in `useFetch`.
 */
export function useApiFetch<T>(
  url: ApiUrl,
  opts: UseApiFetchOptions<T> & { default: () => T },
): AsyncData<T, FetchError<unknown> | undefined>
export function useApiFetch<T>(
  url: ApiUrl,
  opts: UseApiFetchOptions<T>,
): AsyncData<T | undefined, FetchError<unknown> | undefined>
export function useApiFetch<T>(
  url: ApiUrl,
  opts: UseApiFetchOptions<T> & { default?: () => T },
): AsyncData<T | undefined, FetchError<unknown> | undefined> {
  // Called through an untyped alias, exactly as `apiFetch` calls `$fetch` above, and for the
  // same reason: naming `useFetch`'s own signature drags in `UseFetchOptions`, whose
  // `ComputedOptions<any>` expansion is unbounded (see `UseApiFetchOptions`). Even with every
  // type argument pinned this was the file's remaining TS2589 site. `useFetch` is passed the
  // identical arguments it was before, so runtime behaviour — the SSR payload, cookie
  // forwarding, `server: false` — is unchanged; only the compile-time route/option inference
  // is dropped, which this wrapper gives up by design.
  const raw = useFetch as unknown as (
    u: ApiUrl,
    o: UseApiFetchOptions<T> & { default?: () => T },
  ) => AsyncData<T | undefined, FetchError<unknown> | undefined>

  // A reactive URL must be watched EXPLICITLY here, and the mandatory `key` is precisely why.
  // `useFetch` folds the request into its AUTO-generated key and never watches the request
  // itself — its watch list is `[...watchSources, _fetchOptions]` (nuxt/dist/app/composables/
  // fetch.js), with `_request` absent — so a URL change refetches only by changing the key.
  // With `key` pinned to a constant, as it is on every call here, a ref/getter URL fetched once
  // and then went stale: no error, no refetch, just a page rendering the first URL's data
  // forever.
  opts = {
    ...opts,
    onResponseError: ({ response }: { response: Response }) => noteUnauthorized(response.status),
  } as UseApiFetchOptions<T> & { default?: () => T }
  if (typeof url === 'string' || opts.watch === false) return raw(url, opts)
  const requestUrl = computed(() => toValue(url))
  return raw(url, { ...opts, watch: [...(opts.watch ?? []), requestUrl] })
}
