# Nuxt + Cloudflare Application Template

A production-ready starter template for building web applications on Nuxt 4 + Cloudflare Workers.
Includes Google OAuth authentication, D1 database with Drizzle ORM, Tailwind CSS, and a full
deployment pipeline via Wrangler.

> **Free and open source.** This template is provided free of charge, without warranty of any kind,
> by [Cogitations, LLC](https://cogitations.com) as a service to the developer community.
> Licensed under the [MIT License](LICENSE). Use it, fork it, build something great.

**What you get out of the box:**
- Sticky header/nav with logo, Home, About, and Sign In / Sign Out
- Responsive mobile hamburger menu
- Footer with copyright and nav links
- `/about` page linked from the nav (replace with your content)
- Google OAuth sign-in
- JWT session management
- D1 database with a `users` table
- Idempotent migration runner (local + remote)
- Full `npm run` script suite for DB management and deployment

---

## Why Nuxt + Cloudflare?

### Cloudflare Workers

Cloudflare Workers runs your server code at the edge — in data centers physically close to each
user, rather than in a single region. This means lower latency, no cold starts, and genuinely
global availability without any infrastructure management on your part.

**Practical advantages:**

- **Free tier is generous.** 100,000 requests per day at no cost. D1 database includes 5 GB
  storage and 25 million row reads per day on the free plan.
- **No servers to manage.** No EC2 instances, no Kubernetes, no auto-scaling groups. Deploy with
  a single command and Cloudflare handles everything.
- **Edge-native services.** D1 (SQLite database), R2 (object storage), KV (key-value store), and
  Queues are all first-party Cloudflare services that integrate directly into Workers with zero
  network hops.
- **Built-in DDoS protection and CDN.** Static assets are served from Cloudflare's CDN
  automatically. Your Worker sits behind Cloudflare's global network by default.
- **Wrangler CLI.** Local development runs an actual Workers-compatible runtime (Miniflare),
  so what works locally works in production — no surprises at deploy time.
- **Cost predictability.** Pricing is per-request, not per-hour. Idle apps cost nothing.

### Nuxt 4

Nuxt is a full-stack framework built on Vue 3 that handles routing, server-side rendering,
API routes, and build tooling in a single cohesive package. It outputs a Cloudflare Workers-compatible
bundle with a single config flag.

**Practical advantages:**

- **File-based routing.** Drop a file in `pages/` and it becomes a route. No router config.
- **Unified server + client code.** API routes (`server/api/`), middleware, and Vue pages live in
  the same repo and share TypeScript types.
- **SSR with smart hydration.** Pages render on the server for fast first loads and good SEO,
  then hydrate on the client for full interactivity — with no extra configuration.
- **`useFetch` with SSR caching.** Data fetched during SSR is automatically serialized and
  reused on the client, eliminating duplicate requests.
- **Auto-imports.** Vue composables, Nuxt utilities, and your own composables are available
  everywhere without import statements — keeping component files short and readable.
- **Tailwind integration.** `@nuxtjs/tailwindcss` wires up Tailwind with zero config, with
  content scanning and hot-reload included.
- **TypeScript first.** Full type safety from database schema through API responses to Vue
  component props — with Nuxt's auto-generated `.nuxt/tsconfig.json` keeping everything in sync.

### The Combination

The Nuxt + Cloudflare pairing is particularly well-suited for early-stage products and solo
developers. You get a production-grade deployment with authentication, a relational database,
file storage, and a CDN for less than the cost of a single DigitalOcean droplet — and in many
cases, for free. As your app grows, Cloudflare's infrastructure scales with it without any
migration or rearchitecting.

---

## Prerequisites

- **Node.js 20+** — `node --version`
- **Wrangler CLI** — `npx wrangler login` (no global install needed — `wrangler` is a project devDependency)
- **Cloudflare account** — free tier is sufficient
- **Google Cloud account** — for OAuth credentials

---

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/ishapiro/nuxt-ai-template.git my-app
cd my-app
git remote remove origin
npm install
```

> **Important:** `git remote remove origin` detaches your copy from the template repository so you
> can't accidentally push changes back to it. Point git at your own repo once you've created one:
> ```bash
> git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
> ```

### 2. Rename the app

**Option A — AI prompt (fastest)**

Paste the following prompt into Claude Code (or any AI coding assistant) with your values filled in:

```
Rename this app using these values:
- App slug (used in wrangler.toml name, db name, npm scripts): MY_APP_SLUG
- Display name (shown in nav and footer): My App Display Name
- One-sentence description (for meta tags): A short description of what this app does.
- D1 database name (used in wrangler.toml and scripts): my-app-db
- Production domain (used in wrangler.toml routes): myapp.example.com

Do a precise find-and-replace across all project files:
- Replace `REPLACE_APP_NAME` with the app slug
- Replace `REPLACE_APP_DESCRIPTION` with the description
- Replace `App Name` with the display name (in .vue files and README only — not in identifiers)
- Replace `app-db` with the D1 database name (in scripts and package.json)
- Replace `app_db` with the D1 binding name derived from the database name (replace hyphens with underscores)
- Replace `app_session` with a session cookie name derived from the app slug (e.g. myapp_session)
- Replace `app_authed` with an auth indicator cookie name derived from the app slug (e.g. myapp_authed)
- Replace `REPLACE_YOUR_DOMAIN` with the production domain
- In README.md, replace the git clone URL placeholder with the actual repo URL if known

Do not rename TypeScript identifiers, function names, or binding variables beyond the binding name substitution above.
After making all changes, show me a summary of every file that was modified.
```

**Option B — Manual find-and-replace**

| Placeholder | Replace with |
|---|---|
| `REPLACE_APP_NAME` | your app slug (e.g. `my-app`) |
| `REPLACE_APP_DESCRIPTION` | one-sentence description |
| `App Name` | your display name (e.g. `My App`) |
| `app-db` | your D1 database name (e.g. `my-app-db`) |
| `app_db` | D1 binding name — replace hyphens with underscores |
| `app_session` | session cookie name (e.g. `myapp_session`) |
| `app_authed` | auth indicator cookie name (e.g. `myapp_authed`) |
| `REPLACE_DB_ID` | the UUID from `npx wrangler d1 create` output |

Files that need updating:
- `nuxt.config.ts` — app meta, cookie names
- `wrangler.toml` (from `wrangler.toml.example`) — name, domain, DB
- `package.json` — `db:tables` and `db:users` scripts
- `scripts/db-migrate.mjs`, `scripts/db-set-admin.sh`, `scripts/db-backup.mjs`, `scripts/db-restore.mjs` — database name
- `server/utils/db/index.ts` — D1 binding name (`app_db`)
- `components/AppNav.vue`, `components/AppFooter.vue` — display name
- `pages/about.vue`, `pages/index.vue` — content placeholders

### 3. Configure `wrangler.toml`

> **Important:** Wrangler validates `wrangler.toml` on every command — including `d1 create`.
> You must set a valid Worker name before running any `npx wrangler` commands.

```bash
cp wrangler.toml.example wrangler.toml
```

Open `wrangler.toml` and set the Worker name — this is the only field you must change now:

```toml
name = "my-app"   # lowercase letters, numbers, and hyphens only
```

Remove the `[[routes]]` section if you don't have a custom domain yet — and remove the `[vars]`
section with `NUXT_OAUTH_REDIRECT_ORIGIN` along with it (see the comment above `[vars]` in
`wrangler.toml`). If you keep `[[routes]]` with `custom_domain = true`, set
`NUXT_OAUTH_REDIRECT_ORIGIN` in `[vars]` to `https://YOUR_DOMAIN` (this should already be filled
in from the rename step). Leave everything else as-is.

### 4. Create the Cloudflare D1 database

```bash
npx wrangler d1 create app-db
```

Copy the `database_id` UUID from the output and paste it into `wrangler.toml`:

```toml
database_id = "paste-uuid-here"
```

### 5. Set up Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**
2. Click **Create Credentials** → **OAuth 2.0 Client ID** → **Web application**
3. Add these **Authorized Redirect URIs**:
   ```
   http://localhost:8787/api/auth/callback
   https://YOUR_DOMAIN/api/auth/callback
   ```
4. Copy the **Client ID** and **Client Secret**

### 6. Configure local environment

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars`:
```
NUXT_GOOGLE_CLIENT_ID=your-client-id-here
NUXT_GOOGLE_CLIENT_SECRET=your-client-secret-here
NUXT_SESSION_SECRET=   # generate with: openssl rand -hex 32
NUXT_OAUTH_REDIRECT_ORIGIN=http://localhost:8787
NUXT_APP_ENV=development
```

`NUXT_OAUTH_REDIRECT_ORIGIN` is pre-filled in `.dev.vars.example` and should normally be left as
`http://localhost:8787` — it ensures the local Google OAuth callback URL is correct even though
`wrangler.toml` is configured with `custom_domain = true` for production (see Troubleshooting).

### 7. Run database migrations

```bash
npm run db:migrate
```

This creates the `users` table in your local D1 database.

### 8. Start the development server

```bash
npm run dev
```

Open `http://localhost:8787`. You should see:
- A sticky header with **App Name**, **Home**, **About**, and a **Sign in** button
- An `/about` page with placeholder content
- A footer with copyright and nav links

### 9. Make your first user an admin

Sign in with Google, then:

```bash
npm run db:set-admin -- your@email.com
```

Restart the dev server. You'll see an **Admin** link in the nav.

---

## Deploying to Production

### Step 1: Set production secrets

```bash
npx wrangler secret put NUXT_GOOGLE_CLIENT_ID
npx wrangler secret put NUXT_GOOGLE_CLIENT_SECRET
npx wrangler secret put NUXT_SESSION_SECRET
```

### Step 2: Apply migrations to production

```bash
npm run db:migrate:remote
```

### Step 3: Deploy

> **Important:** Always run `npm run db:migrate:remote` before deploying. The deploy command builds
> and pushes your Worker code but does **not** apply database migrations — if your code expects
> a schema change that hasn't been applied yet, production will break.

```bash
npm run deploy
```

### Step 4: Verify

Visit your production URL. Sign in with Google. Run `npm run db:set-admin -- your@email.com` then re-run `npm run db:migrate:remote` is not needed — `db:set-admin` operates on local. For production admin promotion:

```bash
npx wrangler d1 execute app-db --remote --command "UPDATE users SET role = 'admin' WHERE email = 'your@email.com'"
```

---

## Customizing

### Replacing placeholder content

| File | What to change |
|---|---|
| `pages/index.vue` | Home page headline, value proposition, feature cards |
| `pages/about.vue` | About page content |
| `components/AppNav.vue` | Logo, app name, nav links |
| `components/AppFooter.vue` | App name, tagline, footer links |

### Adding a new page

Create `pages/my-page.vue`:

```vue
<template>
  <div class="mx-auto max-w-wide py-12 px-4">
    <h1 class="text-3xl font-bold text-slate-900">My Page</h1>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'My Page — App Name' })
</script>
```

Add it to the nav in `components/AppNav.vue` by adding a `<NuxtLink to="/my-page">` in both the desktop and mobile nav sections.

### Adding a protected page

```vue
<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

// server: false is required on protected pages
const { data } = useFetch('/api/my-data', { key: 'my-data', server: false })
</script>
```

### Adding an admin-only page

```vue
<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'admin'] })
</script>
```

### Adding a new database table

1. Edit `server/utils/db/schema.ts` — add your table using Drizzle's schema builders
2. Generate the SQL migration:
   ```bash
   npm run db:generate
   ```
3. Open the generated file in `drizzle/migrations/` and append the tracking INSERT:
   ```sql
   INSERT INTO __drizzle_migrations (hash, created_at)
   SELECT '000N_Short_Description', (unixepoch() * 1000)
   WHERE NOT EXISTS (
     SELECT 1 FROM __drizzle_migrations WHERE hash = '000N_Short_Description'
   );
   ```
4. Apply it:
   ```bash
   npm run db:migrate:both
   ```

### Adding R2 object storage

Uncomment the R2 section in `wrangler.toml`, create the bucket:

```bash
wrangler r2 bucket create my-app-bucket
```

Then access it in server routes via `event.context.cloudflare.env.app_bucket`.

---

## npm Script Reference

| Script | Description |
|---|---|
| `npm run dev` | Check port → migrate → build → start Wrangler dev server |
| `npm run build` | Production build only (no server start) |
| `npm run preview` | Start Wrangler dev against existing `.output/` |
| `npm run deploy` | Build and deploy to Cloudflare Workers |
| `npm run db:generate` | Generate SQL migration files from schema changes |
| `npm run db:migrate` | Apply pending migrations to local D1 |
| `npm run db:migrate:remote` | Apply pending migrations to production D1 |
| `npm run db:migrate:both` | Apply pending migrations to both local and production |
| `npm run db:backup` | Export local D1 data to `db-backups/` |
| `npm run db:backup:remote` | Export production D1 data to `db-backups/` |
| `npm run db:restore` | Restore from a SQL backup file |
| `npm run db:set-admin` | Promote a user to admin by email (local DB) |
| `npm run db:studio` | Open Drizzle Studio GUI (requires DRIZZLE_DB_URL) |
| `npm run db:tables` | List tables in local D1 |
| `npm run db:users` | List users in local D1 |

---

## Project Structure

```
├── assets/css/main.css       # Tailwind directives + global base styles
├── CLAUDE.md                 # AI coding instructions (read before writing code)
├── components/
│   ├── AppNav.vue            # Header navigation
│   └── AppFooter.vue         # Footer
├── drizzle/migrations/       # SQL migration files
├── layouts/default.vue       # AppNav + main slot + AppFooter
├── middleware/
│   ├── auth.ts               # Requires signed-in user
│   └── admin.ts              # Requires admin role
├── pages/
│   ├── about.vue             # About page (replace content)
│   ├── index.vue             # Home/landing page (replace content)
│   └── login.vue             # Google OAuth sign-in
├── scripts/                  # DB management and dev utilities
├── server/
│   ├── api/auth/             # OAuth flow + session endpoints
│   ├── api/health.get.ts     # DB liveness check
│   └── utils/                # auth, session, db helpers
├── .dev.vars.example         # Environment variable template
├── nuxt.config.ts            # Nuxt configuration
├── tailwind.config.ts        # Tailwind + typography plugin
└── wrangler.toml.example     # Cloudflare Workers configuration template
```

---

## Architecture Notes

**Auth flow:**
1. User clicks "Sign in" → `/api/auth/google` → Google OAuth consent screen
2. Google redirects to `/api/auth/callback` with an authorization code
3. Server exchanges code for access token, fetches Google profile
4. Server upserts user in D1, creates a JWT, sets `app_session` (httpOnly) + `app_authed` cookies
5. User is redirected to `/` or the original destination

**Session flow:**
- `AppNav.vue` and `AppFooter.vue` call `useFetch('/api/auth/session')` on mount
- The session endpoint reads the JWT cookie, verifies it, and returns the user object
- All protected pages share the `app-nav-session` cache key to avoid redundant requests

**Why non-global middleware:**
- Cloudflare Workers with `custom_domain = true` in `wrangler.toml` causes SSR sub-requests (from `useFetch`) to resolve to the custom domain even on localhost, hitting the production Worker. Non-global middleware + `server: false` runs only client-side, avoiding this.

**Why `NUXT_OAUTH_REDIRECT_ORIGIN`:**
- The same `custom_domain = true` quirk that affects SSR sub-requests (above) also affects
  `getRequestURL(event).origin` in OAuth handlers: locally it resolves to the production custom
  domain instead of `localhost:8787`, and in production it resolves with `http://` instead of
  `https://`. Both produce a `redirect_uri` that Google rejects. `NUXT_OAUTH_REDIRECT_ORIGIN`
  (set in `.dev.vars` for local, and in `wrangler.toml`'s `[vars]` for production) overrides the
  derived origin so the redirect URI always matches what's registered in Google Cloud Console.

---

## Troubleshooting

**`port 8787 is already in use`** — Another Wrangler instance is running. Find and stop it: `lsof -i :8787`.

**`D1 binding app_db not available`** — Check that `binding = "app_db"` in your `wrangler.toml` matches the binding name in `server/utils/db/index.ts`.

**OAuth `redirect_uri_mismatch`** — The redirect URI in Google Cloud Console must exactly match
`http://localhost:8787/api/auth/callback` (local) or `https://YOUR_DOMAIN/api/auth/callback`
(production). Check for trailing slashes. If `wrangler.toml` has `[[routes]]` with
`custom_domain = true`, the Worker's derived request origin is unreliable — it resolves to your
production domain even on `localhost`, and to `http://` instead of `https://` in production.
Make sure `NUXT_OAUTH_REDIRECT_ORIGIN` is set: `http://localhost:8787` in `.dev.vars` (already
the default in `.dev.vars.example`), and `https://YOUR_DOMAIN` in `wrangler.toml`'s `[vars]`
(already in `wrangler.toml.example`, replaced automatically during the rename step). A 400 error
at `/api/auth/callback` after the Google consent screen is usually the same root cause —
check the Worker logs for the `redirectUri=` value logged by `/api/auth/google` and
`/api/auth/callback`.

**Session not persisting** — Make sure `NUXT_SESSION_SECRET` is set in `.dev.vars` and is the same value on every restart.

**Build warning: "Duplicated imports useAppConfig"** — This is a known Nuxt 4 + Cloudflare quirk. It's filtered in `nuxt.config.ts` and is safe to ignore.

**`postinstall` fails** — If `@cloudflare/unenv-preset` is not installed yet, the patch script will fail silently. Run `npm install` again after the initial install completes.
