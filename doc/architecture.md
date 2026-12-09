# Architecture notes: why the rules are what they are

`CLAUDE.md` states each rule in one line. This file explains why: the failure each one prevents. Most of these lessons
were learned the expensive way in the production app this template was extracted from.

---

## §1 Scripts

**One command per npm script; `--help` before anything else.** npm appends extra arguments to the *last* command of a
`&&` chain, so `npm run deploy -- --help` on a `build && deploy` chain used to build *and deploy*. A script file sees its
arguments first, and `exitOnHelp` / `exit_on_help` stops on `--help` before any side effect. `tests/unit/cli-help.test.ts`
runs every script with `--help` and fails if one does anything. A stray argument to `deploy.sh` is refused rather than
ignored.

**The script catalog** (`scripts/lib/script-catalog.mjs`, `npm run help`) is the one place a person or an agent learns
what a script does, whether it touches Cloudflare, and whether it's theirs to run.

**One source for each name.** Scripts read the database name from `wrangler.toml` (`scripts/lib/db-name.mjs`) and
pages read the app's name from `runtimeConfig.public.appName`. A name typed into a dozen files means a rename
can miss one, and a script left on the old database name fails only when someone finally runs it.

**Lockfile check.** `npm ci` in CI fails on any drift between `package.json` and `package-lock.json`. Catching it
locally (`npm run lockfile:check`) saves a red build. `.npmrc` pins `legacy-peer-deps=false` so one machine's npm
config can't write a lockfile another machine can't install.

---

## §2 Database (D1)

**Hand-written migrations with a tracker insert.** Drizzle Kit's generated SQL is a draft. D1 is SQLite, and some changes
(dropping a column referenced by a foreign key, changing a type) need a table rebuild that the generator gets wrong. Each
file ends by inserting its own name into `__drizzle_migrations`, so the runner (`scripts/db-migrate.mjs`) is idempotent
and a file is never applied twice.

**The migration runner** retries transient Wrangler and D1 errors and treats *only* "no such table:
__drizzle_migrations" as a fresh database. Anything else aborts: treating a network error as "empty database" once tried
to re-apply every migration to production. `--check` (exit 2 = pending) is read-only and safe to run any time.

**Read retry, never write retry** (`server/utils/db/transient-retry.ts`). D1 occasionally drops a connection
("Network connection lost"). A read can simply run again. A write may already have committed, and running it twice
double-inserts or double-counts, so writes and `batch()` surface the error.

**Query plans.** D1 bills by **rows read**, and Miniflare's local tables are tiny, so a missing index is invisible until
the bill or the latency arrives. `tests/unit/query-plans.test.ts` runs the real handlers against every migration with
production-shaped data, in both planner states. A fresh database has no `sqlite_stat1`, and production has ANALYZE
statistics, and the planner can choose differently in each. It also asserts which index each scenario uses: a plan that
drifts onto another index still "uses an index", and that is how a special-purpose index once hijacked a public query.
`ACCEPTED_FULL_READS` is for reads that *are* the answer (an exact pager total). An unused entry fails, so fixes clean up
after themselves.

**Limits Miniflare doesn't enforce.** Production D1 rejects:
- more than 100 bound parameters in a statement: `inIdList()` passes an id list as one JSON parameter through `json_each`
- a LIKE pattern over 50 bytes ("pattern too complex"): `likeContains()` escapes wildcards and truncates by bytes without
  splitting a character or an escape
- a statement over 100 KB: build bulk inserts in chunks, never one giant `INSERT … VALUES`. `wrangler d1 export`
  backups write one row per statement, so `npm run db:restore` stays under it

Each one works locally and fails in production.

**Paging.** Every list of a growing table is paged. The count shares the list's WHERE, or the pager describes a
different set than the rows. ORDER BY ends with `id`, or rows that tie on the sort key can repeat or vanish between pages.

**Compare-and-set.** Workers run concurrently across isolates and D1 has no interactive transactions, so
read-then-write races. Express the expected state in the `WHERE` and read the outcome from `RETURNING`. For example, an
email code's attempt is spent with `UPDATE … SET attempts = attempts + 1 WHERE attempts < 5 RETURNING`. A UNIQUE
collision (two sign-ins creating the same user at once) is caught with `isUniqueViolation` and resolved by re-selecting
the winner's row.

**No promise memos.** A module-scope cache lives as long as the isolate. Cache a promise, and a single rejection is
served to every later caller until the isolate dies. Cache values only, and prefer no cache: a write in one isolate
never reaches another isolate's cache. `server/utils/settings.ts` reads D1 every time for that reason.

---

## §3 Auth middleware and SSR

**Non-global middleware, `server: false` on protected pages.** With `[[routes]] custom_domain = true`, a server-side
fetch during SSR resolves to the *custom domain*, even under `wrangler dev` on localhost. It hits the production Worker
and returns another database's data or an error. A global middleware would make that fetch on every page. Opt-in
middleware with client-only fetches avoids it entirely. The same quirk breaks `getRequestURL(event).origin` in the OAuth
handlers (production domain locally, `http://` in production), which is why `NUXT_OAUTH_REDIRECT_ORIGIN` exists.

The middleware only *hides* pages. Every API route enforces access itself with `requireSession` / `requireAdmin`.

---

## §4 Client API calls

**`apiFetch` / `useApiFetch` instead of `$fetch` / `useFetch`.** Nitro types every `$fetch` call by matching its URL
against a union of every API route. Past roughly 150 routes, an interpolated URL (`/api/users/${id}`) or a response
generic plus `query` exceeds TypeScript's instantiation ceiling (TS2589, "excessively deep"), and the error moves between
files as code changes. The wrappers take `url: string` and call through an untyped alias, so no route-union type is ever
built at a call site. You give the response type yourself. Adopting the wrapper from the first route means the error
never appears. ESLint enforces it in app code.

**Explicit `key`.** Every call goes through one internal `useFetch` call site, so Nuxt's automatic key would only differ
by URL. A reactive URL is watched explicitly, because with a fixed key Nuxt never refetches when the URL changes.

**Pages vs routes.** `pages/admin.vue` beside `pages/admin/` makes the file the *parent* of every admin route, and they
then render only through its `<NuxtPage />`. Without one, every admin page silently shows the parent.

---

## §5 Sessions, sign-in, hardening

**Revocable JWTs.** A plain JWT can't be withdrawn before it expires. Every request re-reads the user row (role, deleted,
disabled, `session_version`, all memoized per request) and compares the token's `ver`. Any change that should end
sessions bumps the version in the same `UPDATE`. That covers:
- disabling, deleting or demoting a user
- a password change
- an admin password reset

Rotating `NUXT_SESSION_SECRET` ends every session at once.

**Rolling renewal.** Sessions last 7 days and are re-issued after 3 days of use, so an active person stays signed in.
`signedInAt` survives renewal, so "fresh sign-in required" checks (setting a first password) still work.

**Admins via Google only.** A password can be phished or reused, and an emailed code is only as strong as the mailbox.
Google adds 2-step verification and suspicious-login detection. The rule lives in `signInMethodAllowed` and applies at
every request, not just at sign-in. It is lifted only where `isLocalEnv` is true, so the admin pages can be built and
tested before a Google OAuth client exists. Likewise, nobody is routed to Google until a client ID is configured.

**Choosing the sign-in path from the address.** Google-hosted domains are detected by an MX lookup over
DNS-over-HTTPS, which also catches Workspace domains. The result is cached in `email_domains`, so it costs one lookup per
domain. Rows created by an emailed code or by an admin carry `google_sub = 'pending:<uuid>'` until a Google sign-in
adopts them by email. Only a `pending:` row is adopted. A row already linked to a different Google account is refused,
because the same address with a new Google identity means the mailbox changed hands (a recycled Workspace address), and
the new holder must not inherit the old account.

**Replacing a forgotten password.** Changing a password needs the current one, so a stolen cookie can't become
permanent ownership. The exception is a session that began with an emailed code in the last 15 minutes: that person
has just proved they own the mailbox, which is the same proof that would sign them in anyway.

**The last admin.** Demote, disable and delete carry "another active admin exists" in the `UPDATE`'s own `WHERE`
(`server/utils/last-admin.ts`), backed by a partial index over admin rows. Checked beforehand instead, two admins
removing each other at the same moment would each see the other as the one remaining.

**Codes and passwords.**
- Codes are stored hashed, expire in 15 minutes and allow 5 attempts. Requests are capped per address, per IP and per
  site per hour, which bounds both brute force and the mail bill.
- Passwords use PBKDF2-SHA256 at the Workers maximum iteration count.
- The `password_events` ledger enforces per-address attempt limits and per-IP probe limits.
- Every limit is enforced inside the statement that records the attempt (`INSERT … SELECT … WHERE count < max
  RETURNING`). Counting first and inserting afterwards lets a burst of parallel requests all read the same count and
  pass together. A password attempt is therefore written as a failure before the password is checked, and turned into
  a success afterwards (`reservePasswordAttempt` / `settlePasswordAttempt`).
- A code is tied to the browser that requested it by an `httpOnly` cookie (`browserNonce`). Without that, anyone who
  knew an address could post five wrong guesses and use up the attempts on that person's code.
- Both sign-in ledgers hold email and IP addresses and are pruned after 90 days, on about 1 in 100 sign-in requests.
- `burnPasswordTime` makes a missing account take as long as a wrong password, so timing doesn't reveal which addresses
  have accounts.

**`NUXT_APP_ENV` defaults to `'unset'`.** If it defaulted to `production`, a forgotten variable on a staging copy would
grant production behaviour. If it defaulted to `development`, a deployed Worker would hand out `devCode` and open
test-login. Unset is neither (`utils/app-env.ts`).

**Request hardening.**
- **Same-origin writes:** `Sec-Fetch-Site`, with `Origin` as the fallback. `SameSite=Lax` cookies don't cover every
  cross-site write.
- **64 KB body cap:** on every `/api` route except `/api/webhooks/`, and measured even without `Content-Length`, so
  a multi-megabyte JSON body is never parsed.
- **Body fields are `unknown`:** `{"email": 123}` is valid JSON. A handler that calls `.trim()` on it throws, which
  turns bad input into a 500 and lets anyone fill the error log. `textOf()` and `usableEmail()` make it a 422.
- **Internal-only redirect paths:** `/login?redirect=//evil.example` would otherwise be a ready-made phishing link.
- **OAuth `state` bound to the browser by a cookie:** a stolen callback URL can't sign in someone else.

---

## §6 Email

**Cloudflare Email Sending through a binding.** There is no API key to leak or rotate, no third-party account, and the
Worker's own account authorizes the send. All mail leaves through `sendEmail()`, which owns:
- the From address and display name
- the development mock
- mapping the binding's error codes to what the person sees (429 for quota, 502 otherwise)
- logging failures under the `email` source

ESLint forbids touching the binding anywhere else. A second path would skip all of that.

**Local development needs no domain.** `NUXT_EMAIL_MOCK` logs the message to the terminal, `wrangler dev` simulates the
binding, and on a developer machine the API returns the code (`devCode`), which `/login` displays. All three are gated on
`isLocalEnv`, so none of them can survive into production.

---

## §7 Wrangler and build

**Named environments inherit nothing.** A `[env.staging]` block without its own `d1_databases`, `send_email` and `vars`
runs with them undefined. The app then fails only in that environment, in ways that look like code bugs.

**Test server, not a test environment.** `npm run test:serve` runs the normal config on port 8788 with
`--persist-to .wrangler/test-state` and pins the test values with `--var`, which outranks `.dev.vars`. One config, two
databases, no drift.

**Pinned packages.** `vite` is pinned through `overrides`, because a newer minor broke Nuxt's server build
("EXTERNAL_MODULES_CANNOT_BE_TRANSFORMED_TO_MODULES" on `unctx`). Top-level `h3` is pinned to v1 so it matches the
version Nitro uses: a hoisted h3 v2 made every `H3Event` type incompatible. Re-test `build` and `typecheck` before
lifting either pin.

---

## §8 Error logging

The Nitro `error` hook writes every unhandled 5xx to `error_logs`:
- **Path only:** query strings carry OAuth codes and tokens.
- **Capped at 30 rows a minute:** anyone can provoke a 5xx, and each row carries a stack.
- **The cause chain is unwrapped:** a Drizzle error's own message is just the SQL, and the reason is on `cause`.

Client errors (401, 404, 409, 422) are control flow, not failures, and are not logged. Logging is best-effort and never
throws: a failure to log must not replace the error being reported.
