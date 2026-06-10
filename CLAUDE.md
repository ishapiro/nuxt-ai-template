# CLAUDE.md — AI Coding Instructions for This Project

This file tells AI coding assistants (Claude, GitHub Copilot, etc.) how to work in this codebase.
Read this before writing any code.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Nuxt 4, Vue 3 Composition API, TypeScript |
| Styling | **Tailwind CSS only** (see Styling section) |
| Database | Cloudflare D1 (SQLite), Drizzle ORM for schema, native D1 API at runtime |
| Hosting | Cloudflare Workers (via Wrangler) |
| Auth | Google OAuth + custom JWT sessions (`jose` library) |
| Package scripts | See `package.json` — use `npm run` commands, not raw wrangler/nuxt calls |

Reference project (canonical patterns): `~/drvax-code-local/Backtick`

---

## 1. Code Clarity First

**Prefer readable code over micro-optimizations. A future reader (human or AI) should understand the code immediately.**

- Use descriptive variable and function names. `userRows` not `r`. `redirectUri` not `u`.
- Explicit TypeScript types everywhere. Never use `any` — use `unknown` and narrow it.
- Short, single-purpose functions with names that describe what they do.
- Comments only when the **WHY** is non-obvious: hidden constraints, subtle invariants, workarounds for specific bugs. Never write comments that describe WHAT the code does — well-named identifiers do that.
- No premature abstractions. Three similar lines is better than a helper function used once.
- No speculative features. Build only what was asked for.

---

## 2. Styling — Tailwind CSS Only

**Every visual property must be expressed as Tailwind utility classes. No exceptions.**

- No `<style>` blocks in Vue files.
- No `style=""` inline attributes.
- No custom CSS files (except `assets/css/main.css` for `@tailwind` directives and minimal `@layer base` resets).
- No CSS-in-JS, no CSS modules.
- Use `@apply` in `main.css` only for truly global base styles (body, html, ::selection).
- Use Tailwind's `prose` class for rich-text/markdown content.
- Touch targets: always `min-h-[44px]` on interactive elements. Add `touch-manipulation` to prevent tap delay.
- Responsive: mobile-first with `sm:`, `md:`, `lg:` prefixes.
- Brand color: `blue-600` / `blue-700`. Backgrounds: `slate-50`. Text: `slate-800` / `slate-900`.

---

## 3. Vue / Nuxt Conventions

### Always `<script setup lang="ts">`

Never use the Options API. Every page and component uses the Composition API:

```vue
<script setup lang="ts">
// definePageMeta must be the first statement in pages
definePageMeta({ middleware: ['auth'] })
</script>
```

### Data loading with `useFetch`

Always supply an explicit `key:` so Nuxt can cache and invalidate correctly.

```ts
const { data, pending } = await useFetch<ResponseType>('/api/some-resource', {
  key: 'resource-context',
})
```

Key naming: `'resource-pagename'` or `'resource-context'`. For dynamic keys: `key: () => \`admin-item-${id.value}\``.

### `server: false` on protected pages

All `useFetch` calls on protected pages (pages using `middleware: ['auth']`) **must** include `server: false`:

```ts
const { data } = useFetch('/api/my-resource', { key: 'my-key', server: false })
```

Why: Cloudflare Workers with `custom_domain = true` causes SSR sub-requests to hit the production Worker even in local dev, returning stale or errored data.

### `$fetch` for mutations (POST / PUT / PATCH / DELETE)

Use `$fetch` (not `useFetch`) for imperative write operations:

```ts
const result = await $fetch<{ id: number }>('/api/items', {
  method: 'POST',
  body: { name: name.value.trim() },
})
```

### Cache invalidation before navigation

After any mutation that changes data shown on another page, clear the cache before navigating:

```ts
clearNuxtData('resource-context')   // discard and re-fetch on next visit
await navigateTo('/items')

// To refresh without navigating:
await refreshNuxtData('resource-context')
```

### Route params

```ts
const route = useRoute()
const itemId = computed(() => route.params.id as string)
```

### Navigation

Always `await navigateTo(...)`. In `onMounted` callbacks where you can't await: `navigateTo(...)` without await.

---

## 4. Authentication Pattern

**Use non-global middleware. Global middleware breaks local dev with Cloudflare custom domains.**

### Protecting a page

```ts
// In the page's <script setup>
definePageMeta({ middleware: ['auth'] })

// Then use server: false on all useFetch calls in that page
const { data } = useFetch('/api/my-data', { key: 'my-key', server: false })
```

### Protecting an admin page

```ts
definePageMeta({ middleware: ['auth', 'admin'] })
// auth middleware must run first
```

### Server-side route protection

```ts
// In any server/api/*.ts route handler
import { requireSession, requireAdmin } from '~/server/utils/auth'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)   // throws 401 if not authenticated
  // session.sub = user id, session.role = 'admin' | 'user'
})
```

### Why non-global middleware

`middleware/auth.global.ts` (global) runs on every SSR render and its `useFetch('/api/auth/session')` sub-request resolves to the custom domain (e.g. `myapp.example.com`) even on `localhost:8787` — hitting the production Worker and causing 500 errors. Non-global middleware with `server: false` runs only on the client, avoiding this.

---

## 5. Database (D1 + Drizzle)

### Schema changes

1. Edit `server/utils/db/schema.ts`
2. Run `npm run db:generate` — creates a SQL file in `drizzle/migrations/`
3. Append the tracking INSERT to the generated file:
   ```sql
   INSERT INTO __drizzle_migrations (hash, created_at)
   SELECT '000N_Short_Description', (unixepoch() * 1000)
   WHERE NOT EXISTS (SELECT 1 FROM __drizzle_migrations WHERE hash = '000N_Short_Description');
   ```
4. Run `npm run db:migrate` (local) and `npm run db:migrate:remote` (production)

### Runtime queries

Use `useDb(event)` from `server/utils/db/index.ts` — never access the D1 binding directly:

```ts
import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'

const db = useDb(event)
const [user] = await db.select().from(users).where(eq(users.id, session.sub)).limit(1)
```

### SQLite DDL limitations

D1 is SQLite. SQLite does **not** support:
- `ALTER TABLE ... DROP COLUMN`
- `ALTER TABLE ... RENAME COLUMN`

To rename or drop a column: create a new table → copy data → drop old table → rename new table.

---

## 6. Deployment

```bash
npm run dev                    # local dev (migrates, builds, starts Wrangler)
npm run build                  # production build only
npm run deploy                 # build + deploy to Cloudflare

npm run db:migrate             # apply migrations locally
npm run db:migrate:remote      # apply migrations to production
npm run db:migrate:both        # apply to both environments

npm run db:generate            # generate SQL from schema changes
npm run db:set-admin           # promote a user to admin (local)
npm run db:backup              # export local D1 data to SQL
npm run db:backup:remote       # export production D1 data to SQL
npm run db:restore             # restore from SQL backup
npm run db:studio              # open Drizzle Studio (requires DRIZZLE_DB_URL)
npm run db:tables              # list tables in local D1
npm run db:users               # list users in local D1
```

### Environment variables

Local: `.dev.vars` (gitignored, read by Wrangler)
Production: `wrangler secret put NUXT_VARIABLE_NAME`

Key variables:
- `NUXT_GOOGLE_CLIENT_ID` / `NUXT_GOOGLE_CLIENT_SECRET` — Google OAuth
- `NUXT_SESSION_SECRET` — JWT signing key (32+ random bytes)
- `NUXT_OAUTH_REDIRECT_ORIGIN` — overrides the derived OAuth redirect origin; required whenever
  `wrangler.toml` has `[[routes]]` with `custom_domain = true` (the default). `http://localhost:8787`
  locally (`.dev.vars`), `https://YOUR_DOMAIN` in production (`wrangler.toml` `[vars]`)
- `NUXT_APP_ENV` — set to `development` locally, leave blank in production

---

## 7. Known Build Quirks

### "Duplicated imports useAppConfig" warning

Filtered in `nuxt.config.ts` via `nitro.imports.warn`. Root cause: a bug in `unimport`'s `dedupeImports` with Nuxt 4 + Cloudflare Workers. Safe to ignore; the filter keeps build output clean.

### `@cloudflare/unenv-preset` sideEffects patch

The `postinstall` script in `package.json` removes `sideEffects: false` from `@cloudflare/unenv-preset/package.json`. Without this, Wrangler floods the terminal with "ignored-bare-import" warnings. Run `npm install` once to apply.

### `nuxt:module-preload-polyfill` rollup warning

Suppressed in `nuxt.config.ts` via `vite.build.rollupOptions.onwarn`. This is a Nuxt internal plugin that doesn't emit sourcemaps — the warning is harmless.

### OAuth redirect_uri broken by `custom_domain = true`

Same root cause as "Why non-global middleware" (section 4) but affects
`getRequestURL(event).origin` in `server/api/auth/google.get.ts` and
`server/api/auth/callback.get.ts` instead of `useFetch` sub-requests: with `custom_domain = true`
in `wrangler.toml`, the derived origin is wrong both locally (resolves to the production domain)
and in production (resolves with `http://` instead of `https://`), breaking Google's
`redirect_uri` validation. Fixed via `NUXT_OAUTH_REDIRECT_ORIGIN` (see `server/utils/oauth-redirect.ts`
and the "Environment variables" section above) — already pre-configured in
`.dev.vars.example` and `wrangler.toml.example`. Do not remove this override unless you've also
removed `[[routes]]`/`custom_domain = true`.

---

## 8. File Naming and Structure

```
server/api/             # Backend routes — filename = HTTP method (e.g. users.get.ts, users.post.ts)
server/api/[resource]/  # Resource-specific routes
server/utils/           # Server-only utilities (auth, db, session)
server/middleware/       # Server middleware (runs on every request)
middleware/             # Client-side route middleware (auth gates)
components/             # Reusable Vue components
pages/                  # Nuxt page components (file-based routing)
layouts/                # Nuxt layout components
composables/            # Vue composables (useXxx pattern)
utils/                  # Client-side utility functions
```

---

## 9. Adding New Features Checklist

When asked to add a new page or API endpoint:

- [ ] New page: uses `<script setup lang="ts">`, adds `definePageMeta` if protected
- [ ] Protected page: `server: false` on all `useFetch` calls
- [ ] New API route: uses `requireSession()` or `requireAdmin()` from `server/utils/auth.ts`
- [ ] New DB table: schema change → `db:generate` → tracking INSERT → `db:migrate`
- [ ] Styling: Tailwind only — no `<style>` blocks, no inline styles
- [ ] Types: explicit TypeScript types, no `any`
- [ ] Only builds what was asked — no extra features, no premature abstractions
