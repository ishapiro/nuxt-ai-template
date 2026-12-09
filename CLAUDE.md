# CLAUDE.md: rules for AI coding assistants (and people)

> `AGENTS.md` is a symlink to this file, so every coding agent reads the same rules. Edit `CLAUDE.md` only. Each rule is
> one line, plus what enforces it and the `doc/architecture.md` section with the reasoning ("arch §n"). Read that
> section before changing the area.

**Start here.** Setting this template up as a new app, or unsure what you may run? Read `README.md` →
"Instructions for AI assistants": the three-command local setup (`npm install`, `npm run setup`, `npm run dev`; no
accounts needed), the rename, and the table of steps only the person can do. Adding a feature? Follow `README.md` →
"Build your first feature" as the pattern.

**Stack:** Nuxt 4 (Vue 3, `<script setup lang="ts">`), Tailwind, Cloudflare Workers + D1, Drizzle (schema) + native D1 via
Drizzle at runtime, `jose` JWT sessions, Cloudflare Email Sending. Setup and features: `README.md`.

**Skills to load:** schema or migration → `db-migration` · running or writing tests → `testing`.

---

## 0. Working rules
- Build only what was asked. No speculative features, no single-use abstractions, no refactoring beside the change.
- Explicit TypeScript types; never `any` (use `unknown` and narrow). Descriptive names over comments; comment only a
  non-obvious *why*.
- Verify before hand-off: `npm run lint`, `npm run typecheck`, `npm run test:unit`, plus `test:api`/`test:e2e` for the
  area you touched (`testing` skill).

## 1. Cloudflare and deploys (CRITICAL)
- **Ask first** before anything that reaches Cloudflare's servers: `--remote`/`:remote` scripts, `wrangler secret put`,
  any remote D1/R2/KV write. Approval covers one run. Local work needs none. Standing exception: the read-only
  `npm run db:migrate:check`.
- **Never run `npm run deploy`.** The user deploys. Before hand-off, run `npm run db:migrate:check` (exit 2 = pending)
  and tell the user if production needs `npm run db:migrate:remote` first.
- A named `[env.*]` in `wrangler.toml` inherits **no** bindings or vars. Repeat every block there. arch §7.

## 2. Scripts
- `npm run <script>` for everything that has one, never wrangler/nuxt directly. `npm run help` lists them. A new
  script gets an entry in `scripts/lib/script-catalog.mjs`. Exceptions: the one-time `npx wrangler` account commands in
  the README (`login`, `d1 create`, `secret put`, `d1 execute --remote`), which the person runs, and
  `npx playwright install` / a single `npx jest <file>`.
- Scripts take the database name from `wrangler.toml` (`scripts/lib/db-name.mjs`). Never hard-code it.
- Every script answers `-- --help` with no side effects: node calls `exitOnHelp(import.meta.url)` first, bash calls
  `exit_on_help "$0" "$@"`. Keep the header comment current. **No `&&`/`;` chains** in `package.json`; put them in a
  script file (`tests/unit/cli-help.test.ts`). arch §1.

## 3. Styling: Tailwind only
- No `<style>`, no `style=""`, no CSS files beyond `assets/css/main.css` (directives plus `html`/`body` base).
- Mobile-first; interactive elements `min-h-[44px]` + `touch-manipulation`. Brand `blue-600/700`, page `slate-50`, text
  `slate-800/900`. Status: red error, emerald success, amber warning.
- Selectors for tests: `data-test="…"` on anything a test touches.

## 4. Vue / Nuxt
- Auth: non-global middleware only, `definePageMeta({ middleware: ['auth'] })`, admin `['auth', 'admin']` (order
  matters). **Never** `*.global.ts`. Every fetch a page or component makes for signed-in data sets `server: false`
  (the two middleware files' own session read is the only exception). arch §3.
- **Never call `$fetch`/`useFetch`/`useLazyFetch` in app code.** Use `apiFetch` (writes) / `useApiFetch` (reads) from
  `composables/useApi.ts`, with the response type and an explicit string `key` (TS2589; ESLint enforces). arch §4.
- The signed-in user is `useApiFetch<SessionResponse>('/api/auth/session', { key: SESSION_KEY, server: false })`
  (`utils/session-user.ts`). One shared key means one request per page.
- After a mutation: `clearNuxtData('key')` before `navigateTo`; on the same page, `await refreshNuxtData('key')` or
  `refresh()` (assigning into `data.value` doesn't re-run dependants).
- `useHead(() => …)` goes after every ref/computed it reads. Route params: `route.params.id as string`.
- Never pair `pages/x.vue` with `pages/x/`; use `pages/x/index.vue` (`tests/unit/config-guards.test.ts`). arch §4.
- The app's name is `useRuntimeConfig().public.appName` (set by `APP_NAME` in `nuxt.config.ts`). Never type it into a
  page, component or email.
- runtimeConfig flags read from env are real booleans with a `false` default. Test truthiness, never `=== 'true'`.
- Client code imports nothing from `server/` except types. Values shared with the client live in `utils/` (for example
  `utils/user-roles.ts`).

## 5. Server, auth and email
- Every API route starts with `await requireSession(event)` or `await requireAdmin(event)` unless it is deliberately
  public. The session is memoized per request; call it freely.
- Sessions are revocable: anything that changes who a person is or may be (disable, delete, role change, password
  change) bumps `users.session_version` in the same `UPDATE`. arch §5.
- Admin sessions must come from Google (`signInMethodAllowed`). The only exception is a developer machine
  (`isLocalEnv`). Don't add another. arch §5.
- JWTs: `jwtVerify` always pins `algorithms: ['HS256']`. Cookies are set with `secure: secureCookie(event)`
  (`config-guards.test.ts`).
- **Mail goes only through `sendEmail()`** (`server/utils/email.ts`, ESLint enforces), with HTML from
  `renderTransactionalEmail()`. Escape user text with `escapeHtml`. arch §6.
- Dev-only behaviour (`devCode`, test-login, email mock) is gated on `isLocalEnv(config.appEnv)`, never on a mock flag
  alone. `NUXT_APP_ENV` defaults to `'unset'`, which is neither production nor local. arch §5.
- Redirect targets from input go through `internalPathOr()`. New write routes outside `/api/webhooks/` get same-origin
  protection automatically; webhooks verify their own signature. Bodies over 64 KB are refused on every `/api` route except
  webhooks; upload routes need their own cap in `server/utils/body-limits.ts`. arch §5.
- Request bodies are untrusted JSON: type fields `unknown` and read them with `textOf()` / `usableEmail()` or a
  `typeof` check, and answer bad input with 422 and `data.errors`, never a 500.
- Unhandled 5xx are logged automatically (`server/plugins/error-logger.ts`). Failures outside a request use
  `logError(event, { source, message, error })`, and a new `source` gets a tab in `pages/admin/errors.vue`. arch §8.

## 6. Database (D1)
- Schema change → load the `db-migration` skill. `mode: 'timestamp'` columns are Unix **seconds**. Migrations are
  hand-written SQL with the tracker insert; never edit an applied one.
- Runtime access only through `useDb(event)`, never the raw binding. Reads retry transient errors; writes and `batch()`
  never do.
- **Query plans (MANDATORY):** a new or changed query on a growing table gets a scenario in
  `tests/unit/query-plans.test.ts`, and a new growing table gets seeded in `tests/unit/support/query-plan.ts`. Fix scans
  with an index. `ACCEPTED_FULL_READS` only with a reason the user has seen. State the plan in the hand-off
  (`QUERY_PLAN_PRINT=1`). arch §2.
- **D1 limits local doesn't enforce:** 100 bound parameters (id lists via `inIdList()`), 50-byte LIKE patterns (search
  via `likeContains()`), 100 KB per statement (chunk bulk inserts). arch §2.
- **Paging:** every list of a growing table is paged (`parsePaging` + `TablePager`). `count(*)` shares the WHERE; ORDER BY
  ends with an `id` tie-breaker. arch §2.
- Concurrent writes: use compare-and-set (`UPDATE … WHERE <expected state> RETURNING`) and treat zero rows as "someone
  else won"; catch UNIQUE races with `isUniqueViolation` and re-select. Never read-then-write. arch §2.
- Isolate-level memos (module-scope caches) store **values**, never promises: a rejected promise would be served to every
  later caller. Prefer no cache (`server/utils/settings.ts`). arch §2.
- Correlated subqueries: write literal identifier text, never interpolated Column objects (Drizzle strips the qualifiers).

## 7. Build quirks (harmless)
- "Duplicated imports useAppConfig" and `module-preload-polyfill` warnings are filtered in `nuxt.config.ts`. A
  chunk-size warning is new information: look at what grew.
- `wrangler dev` and `test:serve` serve the built `.output`. Rebuild or restart after code or `wrangler.toml` changes.
- `package.json` pins `vite` (override) and top-level `h3` v1 to keep Nuxt's server build and types working. Re-test
  `npm run build` and `npm run typecheck` before lifting either. arch §7.
