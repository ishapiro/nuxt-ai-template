---
name: testing
description: Run or write this repo's tests - which suite covers a change, test:serve and its separate test database, the run lock, seeded accounts, data-test selectors, @mobile tagging, and the query-plan guard. Load before running any npm run test:* command or editing files under tests/.
---

# Testing

Three suites. Pick by what changed; run the cheapest one that covers it.

| Suite | Command | Needs | Covers |
| :-- | :-- | :-- | :-- |
| Unit | `npm run test:unit` | nothing (~seconds) | pure functions, config guards, script `--help`, **query plans** |
| API | `npm run test:api` | `npm run test:serve` running | real HTTP against the Worker: auth flows, admin routes, hardening |
| E2E | `npm run test:e2e` | `npm run test:serve` running | Playwright, desktop + `@mobile` |

One Jest file: `npx jest -c jest.unit.config.ts tests/unit/x.test.ts` (unit) or `npx jest --runInBand tests/api/x.test.ts` (API).
One Playwright spec: `npm run test:e2e -- tests/e2e/x.spec.ts`.

## The test server

`npm run test:serve` migrates **its own** D1 (`.wrangler/test-state`), builds, and serves on **:8788**. It never touches the
database `npm run dev` uses (:8787). Leave it running in its own terminal; rebuild (restart it) after changing app code.

It pins, over your `.dev.vars`: `NUXT_APP_ENV=test` (enables test-login and `devCode`), `NUXT_EMAIL_MOCK=true` (no real
mail), the OAuth origin, a fresh session secret, and a **fresh test-login secret per session** written to `tests/.serve/serve-info.json`. There is
no committed secret; never add one.

## Run lock

Jest and Playwright share the server and database, so both take `tests/.serve/run-lock.json` in global setup. A second run
refuses loudly. A lock left by a killed run: `npm run test:unlock`.

## Accounts and data

- Global setup runs `tests/scripts/seed.mjs`: `admin@example.test` (admin) and `user@example.test` (user), reset to
  enabled, no password. Constants in `tests/scripts/test-env.json`.
- Sign in with test-login, never by driving Google: `ApiClient.signInAs(email)` (API) or the `adminCtx` / `userCtx`
  fixtures (E2E, `tests/fixtures/auth.ts`).
- New accounts: `uniqueEmail()` — per-address rate limits (10 codes/hour) would otherwise trip on re-runs.
- `.test` addresses take the code/password path; `.gtest` stands in for a Google-hosted domain.
- The email-code flow works end to end: the test server returns `devCode` (API) and shows it on `/login`
  (`data-test="email-dev-code"`).

## Writing E2E specs

- Select with `page.getByTestId('…')` — `data-test` attributes, not classes or text that copy edits change.
- Tag a describe/test `@mobile` to also run it at a phone viewport; `@mobile-only` to run it only there.
- Wait for the navigation a click causes (`await expect(page).not.toHaveURL(/\/login/)`) before the next `goto`, or the
  `goto` aborts.

## Query-plan guard (`tests/unit/query-plans.test.ts`)

Runs real handlers and utils against an in-memory SQLite built from every migration and seeded production-shaped
(`tests/unit/support/query-plan.ts`), EXPLAINs every statement, with and without ANALYZE stats. A full read of a large table
fails the test with the statement and plan.

- **New hot query → new scenario** with the index it should seek in `uses`.
- **New table that grows → seed it** at a realistic size in `seedProductionShape()`, or scans are invisible.
- Fix a failure with an index (load the `db-migration` skill) or a better query. Accept a scan in `ACCEPTED_FULL_READS`
  only when the read is the answer itself (a pager total), with a reason; an unused entry fails the suite.
- `QUERY_PLAN_PRINT=1` prints every plan.
