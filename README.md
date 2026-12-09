# Nuxt + Cloudflare Application Template

A production-ready starter for web apps on **Nuxt 4 + Cloudflare Workers + D1**. It ships the generic
infrastructure every app needs (sign-in, user management, error logging, database tooling, tests, CI)
and nothing app-specific, so you start on your own features on day one.

The only third-party services it depends on are **Cloudflare** (hosting, database, email) and **Google**
(sign-in).

> **Free and open source.** This template is provided free of charge, without warranty of any kind,
> by [Cogitations, LLC](https://cogitations.com) as a service to the developer community.
> Licensed under the [MIT License](LICENSE). Use it, fork it, build something great.

---

## Features

### Sign-in and accounts
- **Three ways to sign in, one email box.** The person types their email and the app picks the path:
  - **Google** for Google-hosted addresses (Gmail and Google Workspace, detected by MX lookup)
  - **Password**, once the account has one
  - **Emailed one-time code** for everyone else
- **Passwords done carefully.** PBKDF2-SHA256 through WebCrypto and a NIST-style policy (length plus blocklist). A ledger
  enforces per-address and per-IP attempt limits, and failures take the same time as successes.
- **Rate-limited codes.** Six characters, hashed at rest, 15-minute expiry, five attempts, and caps per address, per IP
  and per site.
- **Revocable sessions.** Signed JWT cookies (HS256, audience pinned, `Secure` outside localhost) with rolling renewal.
  Every request re-checks the user row, so disabling, deleting, demoting or changing a password signs the person out
  everywhere, immediately.
- **Admins must use Google**, which keeps the most powerful accounts behind Google's own security.
- **My account page:** edit your name, and set or change your password.

### User management (admin)
- Searchable, filterable, paged user list (role and status, newest or last sign-in), with cards on mobile and a table on desktop.
- Add users ahead of time, with an optional password; Google sign-in adopts the row by email.
- Change roles, disable or enable, soft-delete, and reset passwords. Every one of these ends the person's live sessions.
- Guard rails: an admin can't demote, disable or delete themselves, and the last active admin can't be removed.
- Per-user detail: password activity (who changed it and when) and recent errors.

### Error logging
- Every unhandled 5xx is written to an `error_logs` table: path only (query strings can carry credentials), capped at
  30 rows a minute, with the error's cause chain.
- `logError()` records failures that happen outside a request; failed email sends log themselves.
- An admin viewer filters by source, expands detail, links to the user, and clears the log with a typed confirmation.

### Database management
- **D1 + Drizzle** schema, with hand-written, idempotent SQL migrations and a safe migration runner:
  - local or remote targets
  - `--check` exits 0, 2 or 1 for "nothing pending", "pending" or "check failed"
  - retries on transient errors
  - only a missing tracker table counts as a fresh database
- **Database Performance page** (`/admin/database`):
  - storage, query volume and latency
  - top queries by rows read, duration and calls
  - findings for scanning queries and missing indexes
  - a schema browser
  - a billed-on-click table-size scan
  - Cloudflare analytics are optional: the page works without a token
- **Read retry** on D1's transient "Network connection lost", for reads only: a retried write could run twice.
- Helpers for the D1 limits Miniflare doesn't enforce: 100 bound parameters (`inIdList`), 50-byte LIKE patterns
  (`likeContains`) and paging (`parsePaging`).
- Backup and restore scripts, a set-admin script, Drizzle Studio.

### Email
- **Cloudflare Email Sending** through a Worker binding: no third-party provider and no API key.
- One `sendEmail()` (ESLint enforces it) with a shared HTML-plus-text layout.
- On a developer machine the binding is simulated or mocked, and the sign-in code appears on the page, so local
  development needs no email domain.

### Site shell
- Sticky header nav:
  - desktop links, an account menu and an Admin link for admins
  - a mobile hamburger menu that closes on navigation, outside click or Escape
- Footer with About, Privacy and Terms; a generic home page whose call to action depends on the session; About, Privacy
  and Terms placeholder pages; admin dashboard.
- Tailwind only, 44 px touch targets, mobile-first.

### Security defaults
- Cross-site writes refused (same-origin middleware), a 64 KB request-body cap on `/api`, open-redirect-safe return paths,
  and OAuth state bound to the browser by a cookie.
- Security headers on every response: `X-Frame-Options`, `nosniff`, `Referrer-Policy`, HSTS and `Permissions-Policy`.
  `noindex` on the API.
- `NUXT_APP_ENV` defaults to *unset*, not *production*: a misconfigured deploy gets neither production's privileges nor a
  developer machine's.

### Developer experience and quality
- **`npm run help`** lists every script, grouped and badged: which ones touch Cloudflare, which are for you to run, and which are destructive.
  Every script answers `-- --help` without doing anything, and none are `&&` chains.
- **Tests:**
  - **unit tests** (Jest)
  - **API tests** (Jest, over real HTTP)
  - **end-to-end tests** (Playwright, desktop and mobile)
  - a **query-plan guard** that EXPLAINs the real queries against production-shaped data and fails on table scans
- **Test server** with its own database, a fresh test-login secret per session, mock email and a run lock.
- **CI** (GitHub Actions, pinned to commit SHAs): lockfile check, lint, typecheck and unit tests.
- **ESLint** with project rules. Client code calls the API only through `apiFetch`/`useApiFetch`, which avoids TypeScript's
  TS2589 blow-up as routes multiply.
- **AI-ready:** `CLAUDE.md` (mirrored as `AGENTS.md`) with the project rules, `doc/architecture.md` with the reasons
  behind them, and Claude Code skills for migrations and testing.

---

## Contents

- [Why Nuxt + Cloudflare?](#why-nuxt--cloudflare)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Authentication setup](#authentication-setup)
- [Email backend (Cloudflare Email Sending)](#email-backend-cloudflare-email-sending)
- [Database Performance page](#database-performance-page)
- [Configuration reference](#configuration-reference)
- [Deploying to production](#deploying-to-production)
- [Customizing](#customizing)
- [Scripts](#scripts)
- [Testing](#testing)
- [Error log](#error-log)
- [Security defaults](#security-defaults)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)

---

## Why Nuxt + Cloudflare?

**Cloudflare Workers** run your server code in data centers close to each user, with no servers to manage, no cold
starts and per-request pricing. **D1** (SQLite), **R2** (object storage), **KV** and **Queues** are first-party services
that plug straight into a Worker. Local development runs the real Workers runtime (Miniflare), so what works locally
works in production.

**Nuxt 4** is a full-stack Vue 3 framework: file-based routing, API routes beside your pages, SSR with hydration,
auto-imports, Tailwind integration and end-to-end TypeScript. It builds a Workers bundle with one config flag.

Together they give an early-stage product a production-grade deployment, with authentication, a relational database,
email and a CDN, for the price of the Workers Paid plan ($5/month), and they scale without re-architecting.

---

## Prerequisites

- **Node.js 22.18+**: `node --version` (the exact version is in `.nvmrc`)
- **Cloudflare account**: `npx wrangler login` (Wrangler is a project devDependency; no global install)
  - The **Workers Paid plan** is required for Email Sending, which mails sign-in codes to any address. On the free plan,
    Google sign-in works, and codes can be mailed only to [verified destination addresses](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/#destination-addresses).
- **A domain on Cloudflare**, to send email from (and, optionally, to serve the app on)
- **Google Cloud account**, for the OAuth client

---

## Quick start

### 1. Clone and install

```bash
git clone https://github.com/ishapiro/nuxt-ai-template.git my-app
cd my-app
git remote remove origin
npm install
```

> `git remote remove origin` detaches your copy from the template so you can't push to it by accident. Add your own
> remote when you have one: `git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git`

### 2. Rename the app

**Option A: AI prompt (fastest).** Paste this into Claude Code (or any AI coding assistant) with your values filled in:

```
Rename this app using these values:
- App slug (used in wrangler.toml name, db name, npm scripts): MY_APP_SLUG
- Display name (shown in nav, footer and emails): My App Display Name
- One-sentence description (for meta tags): A short description of what this app does.
- D1 database name (used in wrangler.toml and scripts): my-app-db
- Production domain (used in wrangler.toml routes and the email From address): myapp.example.com

Do a precise find-and-replace across all project files:
- Replace `REPLACE_APP_NAME` with the app slug
- Replace `REPLACE_APP_DESCRIPTION` with the description
- Replace `App Name` with the display name (in .vue files and README only — not in identifiers)
- Set runtimeConfig appName in nuxt.config.ts to the display name (it signs every email)
- Replace `app-db` with the D1 database name (in scripts and package.json)
- Replace `app_db` with the D1 binding name derived from the database name (replace hyphens with underscores)
- Replace `app_session` with a session cookie name derived from the app slug (e.g. myapp_session)
- Replace `app_authed` with an auth indicator cookie name derived from the app slug (e.g. myapp_authed)
- Replace `REPLACE_YOUR_DOMAIN` with the production domain

Do not rename TypeScript identifiers, function names, or binding variables beyond the binding name substitution above.
After making all changes, show me a summary of every file that was modified.
```

**Option B: manual find-and-replace.**

| Placeholder | Replace with |
|---|---|
| `REPLACE_APP_NAME` | your app slug (e.g. `my-app`). Also set `appName` in `nuxt.config.ts` to your display name. |
| `REPLACE_APP_DESCRIPTION` | one-sentence description |
| `App Name` | your display name (e.g. `My App`) |
| `app-db` | your D1 database name (e.g. `my-app-db`) |
| `app_db` | D1 binding name: the database name with hyphens replaced by underscores |
| `app_session` / `app_authed` | session and auth-indicator cookie names (e.g. `myapp_session`, `myapp_authed`) |
| `REPLACE_YOUR_DOMAIN` | your production domain |
| `REPLACE_DB_ID` | the UUID from `npx wrangler d1 create` |

### 3. Configure `wrangler.toml`

`wrangler.toml` is your Worker's configuration: its name, domain, database binding, email binding and **non-secret**
production variables. It is gitignored, because it holds your account's IDs. The committed `wrangler.toml.example`
is the template.

```bash
cp wrangler.toml.example wrangler.toml
```

Wrangler reads this file on every command, including `d1 create`, so set the name first. Edit `wrangler.toml`:

1. **`name`**: your Worker's name (lowercase letters, numbers and hyphens), e.g. `name = "my-app"`.
2. **`[[routes]]`**: `pattern = "myapp.example.com"` if the app will live on your own domain (the domain must be on
   Cloudflare). **No custom domain yet?** Delete the whole `[[routes]]` block *and* the `NUXT_OAUTH_REDIRECT_ORIGIN`
   line in `[vars]`. The app is then served at `https://<name>.<your-subdomain>.workers.dev`.
3. **`[vars]`**: production's non-secret settings:
   - `NUXT_OAUTH_REDIRECT_ORIGIN = "https://myapp.example.com"`, the exact origin people use, with no trailing slash
   - `NUXT_APP_ENV = "production"`, which you leave as is
   - `NUXT_EMAIL_FROM = "no-reply@myapp.example.com"`, on the domain you onboard to Email Sending
     ([Email backend](#email-backend-cloudflare-email-sending))
4. **`database_id`** under `[[d1_databases]]`: filled in by the next step.
5. Leave `[[send_email]]`, `[assets]` and `[observability]` as they are.

### 4. Create the D1 database

Sign in to Cloudflare once (`npx wrangler login` opens a browser), then:

```bash
npx wrangler d1 create app-db
```

The output includes a block like this:

```toml
[[d1_databases]]
binding = "DB"
database_name = "app-db"
database_id = "0f1e2d3c-…"
```

Copy **only the `database_id` value** into `wrangler.toml`. Keep `binding = "app_db"` as the template has it, because
`server/utils/db/index.ts` looks the database up by that name.

### 5. Create `.dev.vars` (local settings and secrets)

`.dev.vars` is to local development what `wrangler.toml` `[vars]` plus `wrangler secret put` are to production: Wrangler
loads it into the Worker's environment under `npm run dev`. It is gitignored, and you never commit it.

```bash
cp .dev.vars.example .dev.vars
```

Open `.dev.vars` and set each line as follows. The file uses `KEY=value`, one per line, with no quotes and no spaces
around `=`:

| Variable | What to put | Required? |
|---|---|---|
| `NUXT_GOOGLE_CLIENT_ID` | the Client ID from [Authentication setup → step 1](#1-create-the-google-oauth-client); it ends in `.apps.googleusercontent.com` | for Google sign-in (email code and password work without it) |
| `NUXT_GOOGLE_CLIENT_SECRET` | the Client secret from the same screen | with the ID |
| `NUXT_SESSION_SECRET` | the output of `openssl rand -hex 32` (64 hex characters) | **yes**: every sign-in fails without it |
| `NUXT_OAUTH_REDIRECT_ORIGIN` | `http://localhost:8787`, already set | keep it |
| `NUXT_APP_ENV` | `development`, already set. This is what makes sign-in codes appear on the page | keep it |
| `NUXT_EMAIL_FROM` | any address; nothing is sent locally while mock mode is on | keep the default |
| `NUXT_EMAIL_MOCK` | `true`, already set: mail is printed in the terminal | keep it |
| `NUXT_TEST_LOGIN_SECRET` | leave empty (the test server mints its own), or `openssl rand -hex 16` to try test-login by hand | no |
| `NUXT_CLOUDFLARE_API_TOKEN`, `NUXT_CLOUDFLARE_ACCOUNT_ID`, `NUXT_CLOUDFLARE_D1_DATABASE_ID` | leave empty, or see [Database Performance page](#database-performance-page) | no |

A finished `.dev.vars` looks like this (your values will differ):

```bash
NUXT_GOOGLE_CLIENT_ID=123456789012-abc123def456.apps.googleusercontent.com
NUXT_GOOGLE_CLIENT_SECRET=(your client secret)
NUXT_SESSION_SECRET=3f9c…(64 hex characters)…a1
NUXT_OAUTH_REDIRECT_ORIGIN=http://localhost:8787
NUXT_APP_ENV=development
NUXT_EMAIL_FROM=no-reply@example.com
NUXT_EMAIL_MOCK=true
NUXT_TEST_LOGIN_SECRET=
NUXT_CLOUDFLARE_API_TOKEN=
NUXT_CLOUDFLARE_ACCOUNT_ID=
NUXT_CLOUDFLARE_D1_DATABASE_ID=
```

**How it's loaded.** `npm run dev` builds the app into `.output/` and copies `.dev.vars` next to the build, because
`wrangler dev` serves the build, not your source. After you change `.dev.vars`, stop the server (Ctrl-C) and run
`npm run dev` again. Each `NUXT_*` variable fills the matching `runtimeConfig` key in `nuxt.config.ts`: for example,
`NUXT_SESSION_SECRET` becomes `sessionSecret`.

**Never** put production values in `.dev.vars`, and never put `.dev.vars` values in `wrangler.toml`. The production
session secret must be a different value (see [Deploying](#deploying-to-production)).

### 6. Migrate, start, sign in

```bash
npm run db:migrate     # create the local tables
npm run dev            # migrate + build + wrangler dev on http://localhost:8787
```

Sign in at `http://localhost:8787/login`. Use any email address: locally, the sign-in code is shown on the page. Then
make yourself an admin:

```bash
npm run db:set-admin -- you@example.com
```

Admins must sign in with **Google** (see below). Once you're signed in with Google, the nav shows **Admin**.

---

## Authentication setup

### How sign-in works

`/login` asks for an email address, then `POST /api/auth/email/request` decides the path:

| The address… | What happens |
|---|---|
| is hosted by Google (Gmail, Google Workspace; found by an MX lookup over DNS-over-HTTPS, cached in `email_domains`) | sent to **Google sign-in**, with the address pre-filled |
| belongs to an account with a password | asked for the **password** (with "email me a code instead") |
| anything else | a 6-character **code** is emailed. A brand-new account then sets a password; an existing one is offered the chance |

Google sign-in adopts an account created earlier by code or by an admin, matching on email, so a person never ends up
with two accounts.

**Admins must sign in with Google.** An admin session from a password or a code is refused (`server/utils/auth.ts →
signInMethodAllowed`), so the most powerful accounts get Google's protections (2-step verification, suspicious-login
detection). The test suites' `test-login` method is the only exception, and it exists only on a developer machine.

**Sessions** are an HS256 JWT in an `httpOnly` cookie (`app_session`), with a readable `app_authed` cookie the client uses
to know a session exists. They last 7 days and renew while in use. Every request re-reads the user row, and the JWT carries
`session_version`. Any of these takes effect on the next request:
- disabling, deleting or demoting a user
- a password change or admin reset (each bumps the version)

### 1. Create the Google OAuth client

1. In [Google Cloud Console](https://console.cloud.google.com/), create (or pick) a project.
2. **APIs & Services → OAuth consent screen**:
   - user type **External** (or **Internal** for a Workspace-only app)
   - fill in the app name, support email and developer contact
   - scopes: `openid`, `email`, `profile` (the defaults; nothing sensitive)
   - while the app is in **Testing**, only the test users you list can sign in; **Publish** it before launch
3. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**:
   - **Authorized JavaScript origins**: `http://localhost:8787` and `https://YOUR_DOMAIN`
   - **Authorized redirect URIs**: `http://localhost:8787/api/auth/callback` and `https://YOUR_DOMAIN/api/auth/callback`
   - add `http://localhost:8788/api/auth/callback` too if you want to try Google sign-in against the test server
4. Copy the **Client ID** and **Client secret**.

### 2. Set the variables

| Variable | Local (`.dev.vars`) | Production |
|---|---|---|
| `NUXT_GOOGLE_CLIENT_ID` | from step 1 | `npx wrangler secret put NUXT_GOOGLE_CLIENT_ID` |
| `NUXT_GOOGLE_CLIENT_SECRET` | from step 1 | `npx wrangler secret put NUXT_GOOGLE_CLIENT_SECRET` |
| `NUXT_SESSION_SECRET` | `openssl rand -hex 32` | `npx wrangler secret put NUXT_SESSION_SECRET` (a **different** value) |
| `NUXT_OAUTH_REDIRECT_ORIGIN` | `http://localhost:8787` | `[vars]` in `wrangler.toml`: `https://YOUR_DOMAIN` |
| `NUXT_APP_ENV` | `development` | `[vars]` in `wrangler.toml`: `production` |
| `NUXT_TEST_LOGIN_SECRET` | optional (the test server mints its own) | never set |

**Why `NUXT_OAUTH_REDIRECT_ORIGIN`:** with `custom_domain = true` in `wrangler.toml`, the Worker's idea of its own origin
is wrong in both places. Locally it resolves to the production domain, and in production it uses `http://` instead of
`https://`. Either way, Google rejects the `redirect_uri`. This variable pins the origin. Keep it as long as
`[[routes]]` has `custom_domain = true`.

**Rotating `NUXT_SESSION_SECRET`** signs everyone out. That is the emergency "end every session" switch.

### 3. Make the first admin

Sign in with Google once (which creates your user row), then:

```bash
npm run db:set-admin -- you@example.com                     # local
```

For production, run this yourself: it changes the live database.

```bash
npx wrangler d1 execute app-db --remote --command "UPDATE users SET role = 'admin' WHERE email = 'you@example.com'"
```

After that, manage roles from **Admin → Users**.

### Test login

`POST /api/auth/test-login` signs the test suites in without Google. It answers `404` unless **both** of these hold:
- `NUXT_APP_ENV` is `development` or `test`
- `NUXT_TEST_LOGIN_SECRET` is set and matches

`npm run test:serve` mints a fresh secret for every session, so nothing usable is ever committed. Never set it on a
deployed Worker.

---

## Email backend (Cloudflare Email Sending)

The app sends one kind of mail: sign-in codes. It goes through Cloudflare's `send_email` Worker binding, so there is no
API key to manage. The binding is authorized by your Worker's own account. All mail leaves through `sendEmail()` in
`server/utils/email.ts`, and ESLint rejects any other use of the binding.

### 1. Put the sending domain on Cloudflare

The domain in your From address must use Cloudflare DNS (any plan). A subdomain such as `mail.example.com` is fine and
keeps app mail separate from your people's mailboxes.

### 2. Onboard the domain to Email Sending

**Dashboard:** **Compute & AI → Email Service → Email Sending → Onboard Domain**, pick the domain, then **Add records and
onboard**.

**Or the CLI:**

```bash
npx wrangler email sending enable example.com
npx wrangler email sending dns get example.com     # shows the SPF and DKIM records and whether they're live
```

Onboarding adds the **SPF** (TXT) and **DKIM** records to your DNS. They usually take 5–15 minutes to propagate. Also add a
**DMARC** record if the domain has none. Start with monitoring only:

```
_dmarc.example.com  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.com"
```

Tighten it to `p=quarantine` once reports show only your own mail.

> **Plan and limits.** Email Sending needs the **Workers Paid** plan. New accounts start with a conservative daily quota
> that rises with good sending behaviour. Before a domain is onboarded you can only send to *verified destination
> addresses* (Email Routing → Destination Addresses). Anything else fails with `E_RECIPIENT_PLAN_RESTRICTED`.
> Details: [limits](https://developers.cloudflare.com/email-service/platform/limits/),
> [pricing](https://developers.cloudflare.com/email-service/platform/pricing/).

### 3. The binding

Already in `wrangler.toml.example`:

```toml
[[send_email]]
name = "EMAIL"
```

If you add a named environment (`[env.staging]`), repeat this block there: **named environments do not inherit bindings**.

### 4. The From address

```toml
# wrangler.toml [vars]
NUXT_EMAIL_FROM = "no-reply@example.com"   # must be on the onboarded domain
```

The display name is `appName` from `nuxt.config.ts`, so set that to your app's real name. It also heads every email.

### 5. Local development

You need no email setup to work locally:

| Setting | What happens to a sign-in code |
|---|---|
| `NUXT_EMAIL_MOCK=true` (the `.dev.vars.example` default) | the message is logged to the terminal as `[email:mock] to=… subject=…` with its text, and the binding is never called |
| `NUXT_EMAIL_MOCK=false` | `wrangler dev` **simulates** the binding: it logs the message and saves its parts to local files. Nothing is delivered |
| `remote = true` added to `[[send_email]]` | **real mail** is sent from local dev. Use addresses you own, and remove the line before deploying |

In every case a developer machine (`NUXT_APP_ENV=development` or `test`) also gets the code back from the API as
`devCode`, and `/login` shows it in a yellow "Development only" box. `NUXT_EMAIL_MOCK` and `devCode` are ignored when
`NUXT_APP_ENV` is anything else, so a stray value on a deployed Worker can't silently drop real mail or leak a code.

### 6. Production checklist

- [ ] Domain shows **Verified** under Email Sending (or `wrangler email sending dns get` shows every record live)
- [ ] DMARC record exists
- [ ] `NUXT_EMAIL_FROM` is on that domain; `appName` is set
- [ ] `[[send_email]]` is in the deployed `wrangler.toml` (and in every `[env.*]` you use)
- [ ] `NUXT_EMAIL_MOCK` is **not** set in production
- [ ] Workers Paid plan is active
- [ ] After deploying, request a code for an address at a provider other than Google (say Outlook or Fastmail) and check
      it arrives in the inbox, not spam

### Troubleshooting email

Failed sends show under **Admin → Errors → Email**, with Cloudflare's error code. The person sees "We could not send the
email just now".

| Error / symptom | Cause and fix |
|---|---|
| `Email binding EMAIL is not configured` | `[[send_email]]` missing from `wrangler.toml` (or from the `[env.*]` you deployed) |
| `Email is not configured — set NUXT_EMAIL_FROM` | add `NUXT_EMAIL_FROM` to `[vars]` |
| `E_SENDER_DOMAIN_NOT_AVAILABLE` | the From domain isn't onboarded or verified yet. Check `wrangler email sending dns get` |
| `E_RECIPIENT_PLAN_RESTRICTED` | not on Workers Paid, or the domain isn't onboarded: only verified destination addresses work |
| `E_RATE_LIMIT_EXCEEDED` / `E_DAILY_LIMIT_EXCEEDED` | Cloudflare's sending quota; the user sees "try again". Request a higher limit if it's real traffic |
| `E_RECIPIENT_SUPPRESSED` | the address bounced or complained before. Manage it under Email Sending → Suppressions |
| mail lands in spam | missing DMARC, a brand-new domain, or a From domain that doesn't match the DKIM domain |

---

## Database Performance page

`/admin/database` always shows the live schema: tables, indexes, and which tables have none. **Scan tables** counts the
rows in every table. D1 bills that as a read of every row, so it runs only when you press the button, and the result is
cached.

With a Cloudflare API token it also shows:
- storage against D1's 10 GB limit
- read and write volume, and P50, P90 and P99 latency
- the top queries by rows read, duration and calls
- **findings**: queries that read far more rows than they return (a missing index), and large tables with no index

**Set it up:**

1. **Create a token:** Cloudflare dashboard → **My Profile → API Tokens → Create Token → Custom token**:
   - **Account → Account Analytics → Read** (required)
   - **Account → D1 → Read** (optional; adds the exact file size and table count)
   - limit it to your account
2. **Find the IDs:** the **Account ID** is on any zone's Overview page, or from `npx wrangler whoami`. The **D1 database
   ID** is in `wrangler.toml` (`database_id`).
3. **Set them:**

   ```bash
   # production
   npx wrangler secret put NUXT_CLOUDFLARE_API_TOKEN
   # wrangler.toml [vars] (not secrets)
   NUXT_CLOUDFLARE_ACCOUNT_ID = "…"
   NUXT_CLOUDFLARE_D1_DATABASE_ID = "…"
   ```

   Locally, put all three in `.dev.vars`. The page then reports on the **remote** database those IDs name, not your
   local file, and it says so.

The analytics window is 24 hours, 7 days or 30 days. After you fix a slow query, press **Start from today** so old
samples stop reporting it. To silence a scan you have reviewed and decided to keep, add it to `EXEMPT_QUERIES` in
`server/utils/db-deliberate-scans.ts` with the reason and the measurement.

---

## Configuration reference

Settings live in three places, and each variable belongs in exactly one of them per environment:

| Where | Used by | Committed? | Holds |
|---|---|---|---|
| `.dev.vars` | `npm run dev` (and `test:serve`, with test overrides) | **no** (gitignored) | every local setting, secrets included |
| `wrangler.toml` `[vars]` | the deployed Worker | **no** (gitignored; `wrangler.toml.example` is the template) | production's non-secret settings |
| `npx wrangler secret put NAME` | the deployed Worker | stored encrypted at Cloudflare | production's secrets |

| Variable | Local (`.dev.vars`) | Production | Secret? |
|---|---|---|---|
| `NUXT_GOOGLE_CLIENT_ID` | your OAuth client ID | `wrangler secret put` | treat as secret |
| `NUXT_GOOGLE_CLIENT_SECRET` | your OAuth client secret | `wrangler secret put` | **yes** |
| `NUXT_SESSION_SECRET` | `openssl rand -hex 32` | `wrangler secret put`, a **different** value | **yes** |
| `NUXT_OAUTH_REDIRECT_ORIGIN` | `http://localhost:8787` | `[vars]`: `https://YOUR_DOMAIN` | no |
| `NUXT_APP_ENV` | `development` | `[vars]`: `production` | no |
| `NUXT_EMAIL_FROM` | any address | `[vars]`: an address on your onboarded domain | no |
| `NUXT_EMAIL_MOCK` | `true` | **unset** | no |
| `NUXT_TEST_LOGIN_SECRET` | empty or random | **never set** | yes |
| `NUXT_CLOUDFLARE_API_TOKEN` | optional | `wrangler secret put` (optional) | **yes** |
| `NUXT_CLOUDFLARE_ACCOUNT_ID` | optional | `[vars]` (optional) | no |
| `NUXT_CLOUDFLARE_D1_DATABASE_ID` | optional | `[vars]` (optional) | no |

The test server (`npm run test:serve`) reads your `.dev.vars` but overrides `NUXT_APP_ENV` (`test`), `NUXT_EMAIL_MOCK`
(`true`), `NUXT_OAUTH_REDIRECT_ORIGIN` (`:8788`) and `NUXT_TEST_LOGIN_SECRET` (fresh each run). It works even with no
`.dev.vars`.

**Before every commit**, `git status` should never list `.dev.vars` or `wrangler.toml`. Both are in `.gitignore`. If
you ever commit a secret, rotate it (create a new value and `wrangler secret put` it): deleting the commit isn't enough
once it has been pushed.

---

## Deploying to production

You run these yourself; an agent should never deploy.

1. **Secrets** (once):
   ```bash
   npx wrangler secret put NUXT_GOOGLE_CLIENT_ID
   npx wrangler secret put NUXT_GOOGLE_CLIENT_SECRET
   npx wrangler secret put NUXT_SESSION_SECRET
   npx wrangler secret put NUXT_CLOUDFLARE_API_TOKEN     # optional, for /admin/database
   ```
2. **Check `[vars]`** in `wrangler.toml`: `NUXT_APP_ENV = "production"`, `NUXT_OAUTH_REDIRECT_ORIGIN`, `NUXT_EMAIL_FROM`.
3. **Migrations first:**
   ```bash
   npm run db:migrate:check      # exit 2 = migrations pending on production
   npm run db:migrate:remote
   ```
   `npm run deploy` does **not** migrate. Code that expects a column the database doesn't have yet breaks production.
4. **Deploy:** `npm run deploy`
5. **Verify:** sign in with Google, check `/api/health` returns `{"ok":true}`, request a code for a non-Google address,
   and open **Admin → Errors** to confirm it's empty.

---

## Customizing

### Placeholder content

| File | What to change |
|---|---|
| `pages/index.vue` | headline, value proposition, feature cards |
| `pages/about.vue` | About content |
| `pages/privacy.vue`, `pages/terms.vue` | **your real policies, before launch** |
| `components/AppNav.vue` | logo, app name, `LINKS` |
| `components/AppFooter.vue` | name, tagline, links, legal name |
| `pages/admin/index.vue` | a card for each admin page you add |

Every placeholder is marked `REPLACE` in the source.

### A new page

```vue
<template>
  <div class="mx-auto max-w-wide px-4 py-12">
    <h1 class="text-3xl font-bold text-slate-900">My page</h1>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'My page' })
</script>
```

Add it to `LINKS` in `components/AppNav.vue` to put it in both the desktop and mobile menus.

### A protected page

```vue
<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })              // admin: ['auth', 'admin']

const { data } = useApiFetch<MyResponse>('/api/my-data', { key: 'my-data', server: false })
</script>
```

Client code calls the API only through `useApiFetch` (reads) and `apiFetch` (writes), from `composables/useApi.ts`. ESLint
rejects a bare `useFetch` or `$fetch`. Protected pages use `server: false`. On the server, start the handler with
`await requireSession(event)` or `await requireAdmin(event)`.

### A new table

Load the `db-migration` skill (`.claude/skills/db-migration/`) or follow it by hand:
1. Edit `server/utils/db/schema.ts`.
2. Write `drizzle/migrations/NNNN_Name.sql` by hand (`npm run db:generate` gives you a draft) and end it with the tracker
   insert.
3. `npm run db:migrate`.
4. If the table grows with use, seed it in `tests/unit/support/query-plan.ts`, and add a query-plan scenario for its hot
   queries.

### R2 object storage

Uncomment the `[[r2_buckets]]` block in `wrangler.toml`, run `npx wrangler r2 bucket create my-app-bucket`, and read it in
server routes as `event.context.cloudflare.env.app_bucket` (declare it in `server/types/cloudflare.d.ts`). Upload routes
exceed the 64 KB body cap: give them their own limit in `server/utils/body-limits.ts`.

---

## Scripts

`npm run help` prints every script, grouped and badged. `npm run help -- db` filters it, and `npm run <script> -- --help`
explains one script without running it.

| Script | What it does |
|---|---|
| `dev` | check the port → migrate → build → `wrangler dev` on :8787 |
| `build` · `typecheck` · `lint` · `lint:fix` | build, type-check, lint |
| `lockfile:check` | fail if `package-lock.json` is out of step with `package.json` |
| `deploy` | build and deploy to production (**you run it**) |
| `db:generate` | draft SQL from schema changes |
| `db:migrate` · `db:migrate:remote` · `db:migrate:both` | apply pending migrations locally / to production / both |
| `db:migrate:check` | report pending production migrations (exit 2 = pending) |
| `db:backup` · `db:backup:remote` · `db:restore` | export to `db-backups/`, restore from a file |
| `db:set-admin` | make a user an admin (local) |
| `db:tables` · `db:users` | list local tables / users |
| `db:studio` | Drizzle Studio |
| `test:unit` · `test:serve` · `test:api` · `test:e2e` · `test:unlock` | see [Testing](#testing) |

---

## Testing

| Suite | Command | Needs |
|---|---|---|
| Unit, config guards, query-plan guard | `npm run test:unit` | nothing (seconds) |
| API (real HTTP) | `npm run test:api` | `npm run test:serve` running |
| End-to-end (Playwright, desktop and `@mobile`) | `npm run test:e2e` | `npm run test:serve` running |

`npm run test:serve` builds the app and serves it on **:8788** against its **own** D1 state (`.wrangler/test-state`), so
your dev database is never touched. It pins test values over your `.dev.vars`: the test environment, mock email, and a
fresh test-login secret for each session. Both runners take a lock (`npm run test:unlock` clears one left by a killed
run) and seed `admin@example.test` and `user@example.test`.

The **query-plan guard** builds a SQLite database from every migration, fills it with production-shaped rows, runs the real
handlers, and EXPLAINs each statement, both with and without ANALYZE statistics. A table scan fails the test and names
the statement. D1 bills by rows read, and Miniflare's tiny local tables hide scans, so this is where they're caught.

First run of Playwright: `npx playwright install chromium`. Details for writing tests: `.claude/skills/testing/SKILL.md`.

**CI** (`.github/workflows/ci.yml`) runs lockfile check, lint, typecheck and unit tests on every push and pull request. It
needs no secrets.

---

## Error log

**Admin → Errors** lists:
- **api**: every unhandled 5xx, with method, path, status, message and the cause chain
- **email**: failed sends, with Cloudflare's error code and the recipient's domain

Expected client errors (401, 404, 409, 422) are not recorded.

To record a failure that happens outside a request (a `waitUntil` job, say):

```ts
await logError(event, { source: 'my-job', message: 'Sync failed', error: err, detail: { itemId } })
```

Add a tab for a new source in `pages/admin/errors.vue`. Logging never throws: if the database is unreachable it falls
back to the console.

---

## Security defaults

- **Sessions:**
  - HS256 with the algorithm and audience pinned
  - `httpOnly` and `SameSite=Lax`, and `Secure` everywhere but localhost
  - revocable through `session_version`
- **CSRF:** same-origin middleware refuses cross-site `POST`/`PUT`/`PATCH`/`DELETE`, and sign-out ignores cross-site
  requests.
- **Bodies:** `/api` requests over 64 KB are refused before parsing.
- **Redirects:** every post-sign-in redirect must be a path on this site (`utils/internal-path.ts`).
- **Headers:** `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, HSTS and a restrictive
  `Permissions-Policy`; `noindex` on `/api/**` (`routeRules` in `nuxt.config.ts`).
- **CSP:** not set by default, because a wrong CSP breaks pages silently. To add one, put a `Content-Security-Policy`
  header on `/**` in `routeRules`. Start with `Content-Security-Policy-Report-Only` and `default-src 'self'`, plus
  `img-src 'self' https://lh3.googleusercontent.com` for Google avatars if you show them, then enforce it once the
  reports are clean.
- **Environment:** `NUXT_APP_ENV` must be set explicitly. Unset is neither production nor a developer machine.

---

## Project structure

```
├── CLAUDE.md / AGENTS.md         # Rules for AI assistants (and people) — read before writing code
├── doc/architecture.md           # Why each rule exists
├── .claude/skills/               # db-migration, testing
├── components/                   # AppNav, AppFooter, TablePager, SetPasswordFields, EmailCodeStep, …
├── composables/useApi.ts         # apiFetch / useApiFetch — the only way client code calls the API
├── drizzle/migrations/           # Hand-written SQL migrations with tracker inserts
├── layouts/default.vue           # AppNav + page + AppFooter
├── middleware/                   # auth.ts, admin.ts (non-global, opt-in per page)
├── pages/
│   ├── index, about, privacy, terms, login
│   ├── account/                  # My account
│   └── admin/                    # dashboard, users/, errors, database
├── plugins/                      # build-update notice, session keep-alive
├── scripts/                      # dev, deploy, migrate, backup/restore, help; lib/ = catalog and --help
├── server/
│   ├── api/auth/                 # google, callback, email/{request,verify}, password/login, session, logout, test-login
│   ├── api/account/              # profile, password
│   ├── api/admin/                # users, errors, database
│   ├── middleware/               # body limit, same-origin
│   ├── plugins/error-logger.ts   # 5xx → error_logs
│   └── utils/                    # auth, session, db, email, passwords, limits, analytics, …
├── tests/                        # unit/, api/, e2e/, fixtures/, helpers/, scripts/ (serve, seed, run lock)
├── utils/                        # shared client/server helpers (app env, password policy, roles, …)
├── .dev.vars.example             # Every local variable, commented
└── wrangler.toml.example         # Worker config template
```

---

## Troubleshooting

**`port 8787 is already in use`**: another Wrangler is running, and `npm run dev` stops rather than fight it. Find it
with `lsof -i :8787` and stop it.

**`D1 binding app_db not available`**: `binding` in `wrangler.toml` must match `server/utils/db/index.ts`.

**OAuth `redirect_uri_mismatch`, or a 400 at `/api/auth/callback`**: the URI registered in Google must exactly match
`http://localhost:8787/api/auth/callback` or `https://YOUR_DOMAIN/api/auth/callback`, with no trailing slash. With
`custom_domain = true`, also check that `NUXT_OAUTH_REDIRECT_ORIGIN` is set (see
[Authentication setup](#2-set-the-variables)).

**"Admins must sign in with Google"**: expected. Sign out and use **Continue with Google**.

**Signed out after a deploy or restart**: `NUXT_SESSION_SECRET` changed, or it isn't set (every sign-in then fails).

**No code arrives**: locally, the code is on the page and in the terminal. In production, see
[Troubleshooting email](#troubleshooting-email).

**`npm run test:api` says the server isn't ready**: start `npm run test:serve` in another terminal first. "Another test
run already owns the test server" means a run is in progress, or a killed run left a lock: `npm run test:unlock`.

**Build warning "Duplicated imports useAppConfig"**: a known Nuxt 4 + Cloudflare quirk, filtered in `nuxt.config.ts`.
It's harmless.

**`postinstall` fails**: run `npm install` again once `@cloudflare/unenv-preset` is installed.
