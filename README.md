# Nuxt + Cloudflare Application Template

A production-ready starter for web apps on **Nuxt 4 + Cloudflare Workers + D1**. It ships the generic
infrastructure every app needs (sign-in, user management, error logging, database tooling, tests, CI)
and nothing app-specific, so you start on your own features on day one.

It is written to be handed to an **AI coding assistant**: the rules, the reasons behind them and the setup steps are
all in the repo, and a fresh clone runs locally with three commands and no accounts.

> **This repository is a template, not an app.** Don't work in it or deploy it. Make your own copy, rename it, and
> build there: [Quick start](#quick-start-run-it-locally-no-accounts) shows how. The template itself is never
> deployed, and its GitHub Actions checks stay off until you turn them on in your copy.

The only third-party services it depends on are **Cloudflare** (hosting, database, email) and **Google**
(sign-in). Both are needed only when you deploy.

> **Free and open source.** This template is provided free of charge, without warranty of any kind,
> by [Cogitations, LLC](https://cogitations.com) as a service to the developer community.
> Licensed under the [MIT License](LICENSE). Use it, fork it, build something great.

```bash
npm install
npm run setup     # creates wrangler.toml and .dev.vars, generates a session secret
npm run dev       # http://localhost:8787
```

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
- **Admins must use Google** in production, which keeps the most powerful accounts behind Google's own security.
- **Forgotten password:** sign in with an emailed code, then choose a new password without the old one.
- **My account page:** edit your name, and set or change your password.
- **Works before Google is set up:** with no OAuth client, everyone signs in by emailed code.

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
- Whole-database backup and restore scripts, a set-admin script, Drizzle Studio.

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

### Secure by default
- Cross-site writes refused (same-origin middleware), a 64 KB request-body cap on `/api` routes, open-redirect-safe return paths,
  and OAuth state bound to the browser by a cookie.
- Security headers on every response: `X-Frame-Options`, `nosniff`, `Referrer-Policy`, HSTS and `Permissions-Policy`.
  `noindex` on the API.
- `NUXT_APP_ENV` defaults to *unset*, not *production*: a misconfigured deploy gets neither production's privileges nor a
  developer machine's.

### Developer experience and quality
- **`npm run setup`** makes a fresh clone runnable: it creates the two config files and a session secret. No
  accounts are needed to run locally.
- **One place for each name:** the app name is two constants in `nuxt.config.ts`, and the database name is read
  from `wrangler.toml`.
- **`npm run help`** lists every script, grouped and badged: which ones touch Cloudflare, which are for you to run, and which are destructive.
  Every script answers `-- --help` without doing anything, and none are `&&` chains.
- **Tests:**
  - **unit tests** (Jest)
  - **API tests** (Jest, over real HTTP)
  - **end-to-end tests** (Playwright, desktop and mobile)
  - a **query-plan guard** that EXPLAINs the real queries against production-shaped data and fails on table scans
- **Test server** with its own database, a fresh test-login secret per session, mock email and a run lock.
- **CI** (GitHub Actions, pinned to commit SHAs): lockfile check, lint, typecheck and unit tests. Off until you set `CI_ENABLED` in your own repository.
- **ESLint** with project rules. Client code calls the API only through `apiFetch`/`useApiFetch`, which avoids TypeScript's
  TS2589 blow-up as routes multiply.
- **AI-ready:** a brief for AI assistants in this README, `CLAUDE.md` (mirrored as `AGENTS.md`) with the project
  rules, `doc/architecture.md` with the reasons behind them, and skills for migrations and testing.

---

---

## Using this template with an AI coding assistant

### What to tell your assistant

Clone the repo (see [Quick start](#quick-start-run-it-locally-no-accounts)), open it in your AI tool, and paste this
with your values filled in:

```
Use this repository as the template for my new app.

First read README.md (the section "Instructions for AI assistants") and CLAUDE.md, and follow them.

App display name:      My App
One-line description:  A short description of what this app does.
Worker name (slug):    my-app
D1 database name:      my-app-db
Production domain:     myapp.example.com   (or "none yet")

1. Get it running locally and show me it works.
2. Rename it using the values above.
3. Give me the list of steps only I can do, in order, with the exact commands.
Do not deploy and do not run anything against Cloudflare without asking me first.
```

### Instructions for AI assistants

If you are an AI assistant setting up or extending this repository, this section is your brief.

**Read, in this order:**
1. This section.
2. `CLAUDE.md` (also served as `AGENTS.md`): the rules, one line each. They are enforced by ESLint and unit tests.
3. `doc/architecture.md`: why each rule exists. Read the relevant section before changing that area.
4. `.claude/skills/db-migration/SKILL.md` before any schema change, and `.claude/skills/testing/SKILL.md` before
   running or writing tests.

**Phase 1 — run it locally. You can do all of this yourself; no accounts are involved.**
1. `npm install`
2. `npm run setup`
3. `npm run dev`, then check `http://localhost:8787/api/health` returns `{"ok":true}`.
4. Follow [Make it yours](#make-it-yours-rename), then its verification checklist.

**Phase 2 — connect Cloudflare and Google. The person does these; you prepare and explain.**

| Step | Who | Why |
|---|---|---|
| `npm install`, `npm run setup`, `npm run dev`, every local `db:*` script, every `test:*` script | AI | local only |
| Editing `nuxt.config.ts`, `package.json`, `wrangler.toml` and `.dev.vars` with values the person supplies | AI | local files |
| `npx wrangler login` | person | opens a browser for their Cloudflare account |
| `npx wrangler d1 create <name>` | person (or AI, after asking) | creates a billable cloud resource |
| Google Cloud Console: consent screen and OAuth client | person | their Google account, in a browser |
| Cloudflare dashboard: Email Sending onboarding, API token | person | their Cloudflare account, in a browser |
| `npx wrangler secret put …` | person | secrets should never pass through an assistant |
| `npm run db:migrate:remote`, `npm run deploy` | person | changes production |
| Making the first production admin | person | writes to the production database |

Hand the person the Phase 2 steps as a numbered list with the exact commands from
[Connect Cloudflare and Google](#connect-cloudflare-and-google), filled in with their names.

**Rules that matter most** (the full set is in `CLAUDE.md`):
- Never run `npm run deploy`. Ask before any command that reaches Cloudflare (`--remote`, `wrangler secret`, `d1 create`).
- Never commit `wrangler.toml`, `.dev.vars` or anything in `db-backups/`. Never print or paste a secret.
- Use `npm run <script>` for everything that has one (`npm run help` lists them). The one-time `npx wrangler` setup
  commands in this README are the exception, and the person runs them.
- Client code calls the API through `apiFetch`/`useApiFetch` only. Server routes start with `requireSession` or
  `requireAdmin`. Mail goes through `sendEmail`. Tailwind classes only.
- A schema change needs a hand-written migration, and a new query on a growing table needs a query-plan scenario.
- Build what was asked. Do not remove the infrastructure in this template (auth, error log, admin pages, tests)
  unless the person asks.

**Before you say you are done:** `npm run lint`, `npm run typecheck` and `npm run test:unit` pass. For changes to
routes or pages, also run `npm run test:api` and `npm run test:e2e` (they need `npm run test:serve` running).
Report what you ran and what you could not check.

**To add the app's first real feature**, follow [Build your first feature](#build-your-first-feature): it walks one
feature from table to test.

---

## Contents

- [Using this template with an AI coding assistant](#using-this-template-with-an-ai-coding-assistant)
- [Prerequisites](#prerequisites)
- [Quick start: run it locally (no accounts)](#quick-start-run-it-locally-no-accounts)
- [Make it yours (rename)](#make-it-yours-rename)
- [Connect Cloudflare and Google](#connect-cloudflare-and-google)
- [Authentication setup](#authentication-setup)
- [Email backend (Cloudflare Email Sending)](#email-backend-cloudflare-email-sending)
- [Database Performance page](#database-performance-page)
- [Configuration reference](#configuration-reference)
- [Deploying to production](#deploying-to-production)
- [Build your first feature](#build-your-first-feature)
- [Customizing](#customizing)
- [Scripts](#scripts)
- [Testing](#testing)
- [Error log](#error-log)
- [Security in detail](#security-in-detail)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Why Nuxt + Cloudflare?](#why-nuxt--cloudflare)

---

## Prerequisites

**To run locally:** Node.js 22.18 or newer (`node --version`; the exact version is in `.nvmrc`). Nothing else.

**To deploy:**
- A **Cloudflare account**. The **Workers Paid plan** ($5/month) is needed for Email Sending to mail sign-in codes to
  any address. On the free plan Google sign-in works, and codes can be mailed only to
  [verified destination addresses](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/#destination-addresses).
- A **domain on Cloudflare**, to send email from (and, optionally, to serve the app on).
- A **Google Cloud account**, for the OAuth client. Production admins must sign in with Google.

---

## Quick start: run it locally (no accounts)

Start by making **your own copy under your app's name**. Replace `my-app` below with that name.

```bash
git clone https://github.com/ishapiro/nuxt-ai-template.git my-app
cd my-app
git remote remove origin      # cut the link to the template, so you can't push to it by accident
npm install
npm run setup
npm run dev
```

On GitHub you can instead press **Use this template → Create a new repository**, then clone your new repository and
start at `npm install`. Either way, do the [rename](#make-it-yours-rename) before you build anything, and create your
own GitHub repository for the copy when you're ready to push (`git remote add origin <your repo URL>`).

**What `npm run setup` does.** It copies `wrangler.toml.example` to `wrangler.toml` and `.dev.vars.example` to
`.dev.vars`, and writes a random `NUXT_SESSION_SECRET` into `.dev.vars`. It never overwrites a file or a value that
already exists, and it touches nothing outside the folder. Both files are gitignored.

**What `npm run dev` does.** It checks port 8787 is free, creates the local database tables, builds the app and starts
it at `http://localhost:8787`. Wrangler serves the *build*, so after editing code or `.dev.vars`, stop it (Ctrl-C) and
run it again.

**Sign in.** Open `http://localhost:8787/login`, type any email address, and press Continue. No mail is sent locally:
the 6-character code appears in a yellow "Development only" box on the page (and in the terminal). Enter it, choose a
password, and you are in.

**Make yourself an admin.**

```bash
npm run db:set-admin -- you@example.com     # the address you just signed in with
```

Reload the page and the nav shows **Admin**: users, the error log and the database page. On a developer machine an
admin can sign in with a code or password. In production, admins must use Google.

**Check everything works.**

```bash
npm run lint
npm run typecheck
npm run test:unit
```

When you have your own repository: `git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git`.

---

## Make it yours (rename)

The names live in four places. Nothing else needs a find-and-replace.

| What | Where | Example |
|---|---|---|
| Display name and description | `APP_NAME` and `APP_DESCRIPTION`, the two constants at the top of `nuxt.config.ts` | `'My App'` |
| Package name | `"name"` in `package.json` (then `npm install` to update the lockfile) | `"my-app"` |
| Worker name | `name` in `wrangler.toml` | `"my-app"` |
| Database name | `database_name` in `wrangler.toml` | `"my-app-db"` |

`APP_NAME` feeds the nav, footer, page titles, meta tags and every email. The database scripts read `database_name`
from `wrangler.toml`. Keep `binding = "app_db"`: it is an internal name the code uses, not something users see.

Then replace the placeholder content. Every spot is marked `REPLACE` in the source:

| File | What to change |
|---|---|
| `pages/index.vue` | tagline, headline, value proposition, feature cards |
| `pages/about.vue` | About content |
| `pages/privacy.vue`, `pages/terms.vue` | **your real policies, before launch** |
| `components/AppNav.vue` | logo mark, `LINKS` |
| `components/AppFooter.vue` | tagline, legal name |
| `pages/login.vue` | heading and intro text |
| `utils/password-policy.ts` | add your app's name to the blocked-password list |
| `README.md`, `LICENSE` | replace with your own |

**Verification checklist:**

```bash
git grep -n "App Name"            # no hits outside README.md
git grep -n "REPLACE" -- . ':!README.md' ':!wrangler.toml.example'    # only spots you chose to leave
git status --short                 # wrangler.toml and .dev.vars are NOT listed
npm run lint
npm run typecheck
npm run test:unit
```

---

## Connect Cloudflare and Google

These steps need your accounts, so a person does them. Do them once, when you are ready to deploy or want Google
sign-in locally. Each links to its detailed section.

1. **Sign in to Cloudflare:** `npx wrangler login` (opens a browser).
2. **Create the database:**
   ```bash
   npx wrangler d1 create my-app-db        # the database_name from wrangler.toml
   ```
   The output prints a block containing `database_id = "…"`. Copy **only that id** into `wrangler.toml`, replacing
   `REPLACE_DB_ID`. Ignore the `binding = "DB"` line it suggests: keep `binding = "app_db"`.
3. **Choose where it is served.** With no changes, the app deploys to `https://my-app.<your-subdomain>.workers.dev`.
   For your own domain (it must be on Cloudflare), in `wrangler.toml` uncomment the `[[routes]]` block and the
   `NUXT_OAUTH_REDIRECT_ORIGIN` line, and replace `REPLACE_YOUR_DOMAIN` in both.
4. **Google sign-in:** [Authentication setup](#authentication-setup).
5. **Email:** [Email backend](#email-backend-cloudflare-email-sending).
6. **Optional, the database analytics page:** [Database Performance page](#database-performance-page).
7. **Deploy:** [Deploying to production](#deploying-to-production).

---

## Authentication setup

### How sign-in works

`/login` asks for an email address, then `POST /api/auth/email/request` decides the path:

| The address… | What happens |
|---|---|
| is hosted by Google (Gmail, Google Workspace; found by an MX lookup over DNS-over-HTTPS, cached in `email_domains`) **and** a Google client is configured | sent to **Google sign-in**, with the address pre-filled |
| belongs to an account with a password | asked for the **password** (with "email me a code instead") |
| anything else | a 6-character **code** is emailed. A brand-new account then sets a password; an existing one is offered the chance |

Google sign-in adopts an account created earlier by code or by an admin, matching on email, so a person never ends up
with two accounts. An account already linked to one Google account is never handed to a different one: if a mailbox
changes hands, the new holder is refused by Google sign-in and an admin decides what happens to the old account. Until `NUXT_GOOGLE_CLIENT_ID` is set, nobody is sent to Google and everyone signs in by code.

**Forgotten password.** "Email me a code instead" signs the person in, and for the next 15 minutes the account page
lets them choose a new password without the old one.

**Admins must sign in with Google** on any deployed Worker. An admin session from a password or a code is refused
(`server/utils/auth.ts → signInMethodAllowed`), so the most powerful accounts get Google's protections (2-step
verification, suspicious-login detection). The rule is lifted only on a developer machine
(`NUXT_APP_ENV=development` or `test`), so the admin pages can be built before a Google client exists.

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
   - **Authorized JavaScript origins**: `http://localhost:8787` and your production origin
   - **Authorized redirect URIs**: `http://localhost:8787/api/auth/callback` and
     `https://YOUR_DOMAIN/api/auth/callback` (or `https://my-app.<your-subdomain>.workers.dev/api/auth/callback`)
4. Copy the **Client ID** and **Client secret**.

### 2. Set the values

**Locally**, paste them into `.dev.vars` and restart `npm run dev`:

```bash
NUXT_GOOGLE_CLIENT_ID=123456789012-abc123def456.apps.googleusercontent.com
NUXT_GOOGLE_CLIENT_SECRET=(your client secret)
```

**In production**, they are secrets (you will be prompted for each value):

```bash
npx wrangler secret put NUXT_GOOGLE_CLIENT_ID
npx wrangler secret put NUXT_GOOGLE_CLIENT_SECRET
npx wrangler secret put NUXT_SESSION_SECRET      # openssl rand -hex 32 — NOT the value in .dev.vars
```

**`NUXT_OAUTH_REDIRECT_ORIGIN`** is needed whenever `wrangler.toml` has `custom_domain = true`. With a custom domain the
Worker's idea of its own origin is wrong in both places: locally it resolves to the production domain, and in production
it uses `http://` instead of `https://`. Either way Google rejects the `redirect_uri`. Locally it is
`http://localhost:8787` (already in `.dev.vars`); in production it is `https://YOUR_DOMAIN` in `wrangler.toml` `[vars]`.

**Rotating `NUXT_SESSION_SECRET`** signs everyone out. That is the emergency "end every session" switch.

### 3. Make the first admin

**Locally:** sign in once, then `npm run db:set-admin -- you@example.com`.

**In production:** sign in **with Google** once (which creates your user row), then run this yourself. It changes the
live database:

```bash
npx wrangler d1 execute my-app-db --remote --command "UPDATE users SET role = 'admin' WHERE email = 'you@example.com'"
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

The display name is `APP_NAME` from `nuxt.config.ts`. It also heads every email.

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
- [ ] `NUXT_EMAIL_FROM` is on that domain; `APP_NAME` is set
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

---

## Configuration reference

Settings live in three places, and each variable belongs in exactly one of them per environment:

| Where | Used by | Committed? | Holds |
|---|---|---|---|
| `.dev.vars` | `npm run dev` | **no** (gitignored) | every local setting, secrets included |
| `wrangler.toml` `[vars]` | the deployed Worker | **no** (gitignored; `wrangler.toml.example` is the template) | production's non-secret settings |
| `npx wrangler secret put NAME` | the deployed Worker | stored encrypted at Cloudflare | production's secrets |

Each `NUXT_*` variable fills the matching `runtimeConfig` key in `nuxt.config.ts`: `NUXT_SESSION_SECRET` becomes
`sessionSecret`, and so on.

### `.dev.vars`, line by line

`npm run setup` creates this file and it works as created. The format is `KEY=value`, one per line, with no quotes and
no spaces around `=`. Restart `npm run dev` after changing it.

| Variable | What to put | Needed locally? |
|---|---|---|
| `NUXT_SESSION_SECRET` | 64 hex characters. `npm run setup` generates it; by hand, `openssl rand -hex 32` | **yes**: every sign-in fails without it |
| `NUXT_GOOGLE_CLIENT_ID` | the Client ID from [Authentication setup](#1-create-the-google-oauth-client); it ends in `.apps.googleusercontent.com` | no: leave empty and everyone signs in by code |
| `NUXT_GOOGLE_CLIENT_SECRET` | the Client secret from the same screen | with the ID |
| `NUXT_OAUTH_REDIRECT_ORIGIN` | `http://localhost:8787` | keep the default |
| `NUXT_APP_ENV` | `development`. This is what shows sign-in codes on the page and lets a local admin sign in without Google | keep the default |
| `NUXT_EMAIL_FROM` | any address; nothing is sent while mock mode is on | keep the default |
| `NUXT_EMAIL_MOCK` | `true`: mail is printed in the terminal | keep the default |
| `NUXT_TEST_LOGIN_SECRET` | empty (the test server mints its own) | no |
| `NUXT_CLOUDFLARE_API_TOKEN`, `NUXT_CLOUDFLARE_ACCOUNT_ID`, `NUXT_CLOUDFLARE_D1_DATABASE_ID` | empty, or see [Database Performance page](#database-performance-page) | no |

A finished `.dev.vars` with Google sign-in enabled looks like this (your values will differ):

```bash
NUXT_SESSION_SECRET=3f9c…(64 hex characters)…a1
NUXT_GOOGLE_CLIENT_ID=123456789012-abc123def456.apps.googleusercontent.com
NUXT_GOOGLE_CLIENT_SECRET=(your client secret)
NUXT_OAUTH_REDIRECT_ORIGIN=http://localhost:8787
NUXT_APP_ENV=development
NUXT_EMAIL_FROM=no-reply@example.com
NUXT_EMAIL_MOCK=true
NUXT_TEST_LOGIN_SECRET=
NUXT_CLOUDFLARE_API_TOKEN=
NUXT_CLOUDFLARE_ACCOUNT_ID=
NUXT_CLOUDFLARE_D1_DATABASE_ID=
```

### `wrangler.toml`, line by line

| Setting | What to put | When |
|---|---|---|
| `name` | your Worker's name: lowercase letters, numbers, hyphens | before deploying |
| `[[routes]]` (commented out) | uncomment and set `pattern` to your domain to serve the app there | optional |
| `[vars]` `NUXT_APP_ENV` | `"production"` | leave as is |
| `[vars]` `NUXT_EMAIL_FROM` | an address on the domain you onboard to Email Sending | before deploying |
| `[vars]` `NUXT_OAUTH_REDIRECT_ORIGIN` (commented out) | `"https://YOUR_DOMAIN"`; uncomment together with `[[routes]]` | with a custom domain |
| `[vars]` `NUXT_CLOUDFLARE_ACCOUNT_ID`, `NUXT_CLOUDFLARE_D1_DATABASE_ID` (commented out) | see [Database Performance page](#database-performance-page) | optional |
| `[[send_email]]` `name = "EMAIL"` | leave as is | |
| `[[d1_databases]]` `binding` | `"app_db"`: leave as is | |
| `[[d1_databases]]` `database_name` | your database's name | before `d1 create` |
| `[[d1_databases]]` `database_id` | the id printed by `npx wrangler d1 create` | before deploying |

### Production values at a glance

| Variable | Where | Secret? |
|---|---|---|
| `NUXT_SESSION_SECRET` | `wrangler secret put` (a different value from local) | **yes** |
| `NUXT_GOOGLE_CLIENT_ID`, `NUXT_GOOGLE_CLIENT_SECRET` | `wrangler secret put` | **yes** |
| `NUXT_CLOUDFLARE_API_TOKEN` (optional) | `wrangler secret put` | **yes** |
| `NUXT_APP_ENV`, `NUXT_EMAIL_FROM`, `NUXT_OAUTH_REDIRECT_ORIGIN`, the two Cloudflare IDs | `wrangler.toml` `[vars]` | no |
| `NUXT_EMAIL_MOCK`, `NUXT_TEST_LOGIN_SECRET` | **never set in production** | |

**Never** put production values in `.dev.vars`, and never put secrets in `wrangler.toml`. `git status` should never
list `.dev.vars` or `wrangler.toml`. If you ever commit a secret, rotate it (create a new value and
`wrangler secret put` it): deleting the commit isn't enough once it has been pushed.

---

## Deploying to production

A person runs these; an AI assistant should never deploy. Finish
[Connect Cloudflare and Google](#connect-cloudflare-and-google) first.

1. **Secrets** (once; each command prompts for the value):
   ```bash
   npx wrangler secret put NUXT_SESSION_SECRET           # openssl rand -hex 32
   npx wrangler secret put NUXT_GOOGLE_CLIENT_ID
   npx wrangler secret put NUXT_GOOGLE_CLIENT_SECRET
   npx wrangler secret put NUXT_CLOUDFLARE_API_TOKEN     # optional, for /admin/database
   ```
2. **Check `wrangler.toml`:** no `REPLACE_` values left in the lines you use (`grep -n REPLACE_ wrangler.toml`).
3. **Migrations first:**
   ```bash
   npm run db:migrate:check      # exit 2 = migrations pending on production
   npm run db:migrate:remote
   ```
   `npm run deploy` does **not** migrate. Code that expects a column the database doesn't have yet breaks production.
4. **Deploy:** `npm run deploy`
5. **Turn on CI** for your repository, if you haven't: `gh variable set CI_ENABLED --body true`
   ([Testing](#testing)).
6. **Verify:**
   - `https://YOUR_APP/api/health` returns `{"ok":true}`
   - sign in with Google, then make yourself the first admin ([step 3 above](#3-make-the-first-admin))
   - request a code for a non-Google address and check it arrives
   - **Admin → Errors** is empty

---

## Build your first feature

One feature, end to end, the way the template expects it: a private list of notes. Use it as the pattern for your own.

**1. The table.** Add it to `server/utils/db/schema.ts`:

```ts
export const notes = sqliteTable('notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  body: text('body').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => [
  // The list filters by user and sorts by date, so the index leads with both.
  index('notes_user_created_idx').on(table.userId, table.createdAt),
])
```

**2. The migration.** Hand-write `drizzle/migrations/0002_Notes.sql` (the next number in sequence), ending with the
tracker insert, then run `npm run db:migrate`:

```sql
CREATE TABLE IF NOT EXISTS `notes` (
  `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` INTEGER NOT NULL REFERENCES `users`(`id`),
  `body` TEXT NOT NULL,
  `created_at` INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS `notes_user_created_idx` ON `notes` (`user_id`, `created_at`);

INSERT INTO __drizzle_migrations (hash, created_at)
SELECT '0002_Notes', (unixepoch() * 1000)
WHERE NOT EXISTS (SELECT 1 FROM __drizzle_migrations WHERE hash = '0002_Notes');
```

**3. The API.** `server/api/notes/index.get.ts`: guarded, paged, with the count sharing the WHERE and an `id`
tie-breaker on the sort:

```ts
import { desc, eq, sql } from 'drizzle-orm'
import { notes } from '~/server/utils/db/schema'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const { page, pageSize, offset } = parsePaging(getQuery(event), { defaultSize: 25, maxSize: 100 })
  const db = useDb(event)
  const mine = eq(notes.userId, session.sub)

  const [countRow] = await db.select({ count: sql<number>`count(*)` }).from(notes).where(mine)
  const rows = await db.select().from(notes).where(mine)
    .orderBy(desc(notes.createdAt), desc(notes.id)).limit(pageSize).offset(offset)

  return { notes: rows, page, pageSize, total: Number(countRow?.count ?? 0) }
})
```

`server/api/notes/index.post.ts`: validate every field (JSON can carry any type) and answer bad input with 422:

```ts
import { notes } from '~/server/utils/db/schema'
import { textOf } from '~/utils/text-input'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const body = await readBody<{ body?: unknown } | null>(event)
  const text = textOf(body?.body).trim()
  if (!text || text.length > 2000) {
    throw createError({ statusCode: 422, data: { errors: { body: 'Write between 1 and 2,000 characters' } } })
  }
  const [note] = await useDb(event).insert(notes)
    .values({ userId: session.sub, body: text, createdAt: new Date() }).returning()
  setResponseStatus(event, 201)
  return note
})
```

**4. The page.** `pages/notes/index.vue`: opt in to `auth`, fetch on the client with an explicit key, refresh after a
write:

```vue
<template>
  <div class="mx-auto max-w-content px-4 py-12">
    <h1 class="text-3xl font-bold text-slate-900">Notes</h1>
    <form class="mt-6 flex gap-2" @submit.prevent="add">
      <input
        v-model="draft"
        data-test="note-input"
        aria-label="New note"
        class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm"
      >
      <button
        type="submit"
        data-test="note-add"
        class="min-h-[44px] touch-manipulation rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
      >
        Add
      </button>
    </form>
    <p v-if="error" class="mt-2 text-sm text-red-600">{{ error }}</p>
    <ul class="mt-6 space-y-2" data-test="note-list">
      <li v-for="note in data?.notes ?? []" :key="note.id" class="rounded-lg border border-slate-200 bg-white p-3 text-sm">
        {{ note.body }}
      </li>
    </ul>
    <TablePager
      v-if="data"
      v-model:page="page"
      :page-size="data.pageSize"
      :total="data.total"
      :pending="pending"
      label="note"
      test-id="notes"
    />
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'

definePageMeta({ middleware: ['auth'] })
useHead({ title: 'Notes' })

interface Note { id: number; body: string; createdAt: string }

const page = ref(1)
const { data, pending, refresh } = useApiFetch<{ notes: Note[]; page: number; pageSize: number; total: number }>('/api/notes', {
  key: 'notes',
  server: false,
  query: computed(() => ({ page: page.value })),
})

const draft = ref('')
const error = ref('')
async function add() {
  error.value = ''
  try {
    await apiFetch('/api/notes', { method: 'POST', body: { body: draft.value } })
    draft.value = ''
    await refresh()
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, 'Could not save the note. Please try again.')
  }
}
</script>
```

**5. The nav link.** Add `{ to: '/notes', label: 'Notes' }` to `LINKS` in `components/AppNav.vue`. It appears in the
desktop and mobile menus.

**6. The query-plan guard.** `notes` grows with use, so seed it in `tests/unit/support/query-plan.ts` and add a scenario
to `tests/unit/query-plans.test.ts` that calls the list route and names `notes_user_created_idx`. The count is an exact
pager total, so it needs an `ACCEPTED_FULL_READS` entry with the reason, or a cap. `npm run test:unit` then fails if a
later change makes the list scan the table.

**7. The tests.** An API test in `tests/api/` (signed out gets 401; one user cannot see another's notes; bad input gets
422) and a Playwright spec in `tests/e2e/` using the `data-test` ids. Run them with `npm run test:serve` in one terminal
and `npm run test:api` / `npm run test:e2e` in another.

**8. Hand-off.** `npm run lint`, `npm run typecheck`, `npm run test:unit`. Production needs
`npm run db:migrate:remote` before the next deploy: say so.

---

## Customizing

### A new public page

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

Add it to `LINKS` in `components/AppNav.vue` to put it in both menus.

### An admin page

`definePageMeta({ middleware: ['auth', 'admin'] })` on the page, `await requireAdmin(event)` first in every route it
calls, and a card for it in `pages/admin/index.vue`.

### R2 object storage

Uncomment the `[[r2_buckets]]` block in `wrangler.toml`, run `npx wrangler r2 bucket create my-app-bucket`, and read it in
server routes as `event.context.cloudflare.env.app_bucket` (declare it in `server/types/cloudflare.d.ts`). Upload routes
exceed the 64 KB body cap: give them their own limit in `server/utils/body-limits.ts`.

### Cookie names

`app_session` and `app_authed` only need renaming if two apps share one hostname. Change `sessionCookieName` in
`nuxt.config.ts`, and `AUTH_INDICATOR_COOKIE` in both `server/utils/session.ts` and
`plugins/session-keepalive.client.ts`.

---

## Scripts

`npm run help` prints every script, grouped and badged. `npm run help -- db` filters it, and `npm run <script> -- --help`
explains one script without running it.

| Script | What it does |
|---|---|
| `setup` | first-time local setup: creates `wrangler.toml` and `.dev.vars`, generates a session secret |
| `dev` | check the port → migrate → build → `wrangler dev` on :8787 |
| `build` · `typecheck` · `lint` · `lint:fix` | build, type-check, lint |
| `lockfile:check` | fail if `package-lock.json` is out of step with `package.json` |
| `deploy` | build and deploy to production (**a person runs it**) |
| `db:generate` | draft SQL from schema changes |
| `db:migrate` · `db:migrate:remote` · `db:migrate:both` | apply pending migrations locally / to production / both |
| `db:migrate:check` | report pending production migrations (exit 2 = pending) |
| `db:backup` · `db:backup:remote` | export the whole database to one file in `db-backups/` |
| `db:restore` | load a backup into an **empty** database |
| `db:set-admin` | make an existing user an admin (local) |
| `db:tables` · `db:users` | list local tables / users |
| `db:studio` | Drizzle Studio |
| `test:unit` · `test:serve` · `test:api` · `test:e2e` · `test:unlock` | see [Testing](#testing) |

**Backups** contain email addresses and password hashes. `db-backups/` is gitignored; keep the files somewhere safe.
A backup restores into an empty database: locally, delete `.wrangler/state` first; for production, restore into a newly
created database and point `wrangler.toml` at it.

---

## Testing

| Suite | Command | Needs |
|---|---|---|
| Unit, config guards, query-plan guard | `npm run test:unit` | nothing (seconds) |
| API (real HTTP) | `npm run test:api` | `npm run test:serve` running |
| End-to-end (Playwright, desktop and `@mobile`) | `npm run test:e2e` | `npm run test:serve` running |

`npm run test:serve` builds the app and serves it on **:8788** against its **own** D1 state (`.wrangler/test-state`), so
your dev database is never touched. It needs `wrangler.toml` (`npm run setup`) but not `.dev.vars`: it pins its own
session secret, test-login secret, test environment and mock email on every run. Both runners take a lock
(`npm run test:unlock` clears one left by a killed run) and seed `admin@example.test` and `user@example.test`.

The **query-plan guard** builds a SQLite database from every migration, fills it with production-shaped rows, runs the real
handlers, and EXPLAINs each statement, both with and without ANALYZE statistics. A table scan fails the test and names
the statement. D1 bills by rows read, and Miniflare's tiny local tables hide scans, so this is where they're caught.

First run of Playwright: `npx playwright install chromium`. Details for writing tests: `.claude/skills/testing/SKILL.md`.

**CI** (`.github/workflows/ci.yml`) runs the lockfile check, lint, typecheck and unit tests on pull requests and on
pushes to `main`. It needs no secrets and no Cloudflare access.

CI is **off until you turn it on**. Every run is skipped unless the repository variable `CI_ENABLED` is `true`, so the
template, and a copy you haven't deployed yet, never show a failed or pending check. Turn it on in your own repository
when you start your first deploy:

```bash
gh variable set CI_ENABLED --body true
```

or on GitHub: **Settings → Secrets and variables → Actions → Variables → New repository variable**. Delete the variable
to turn CI off again.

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

## Security in detail

- **Sessions:**
  - HS256 with the algorithm and audience pinned
  - `httpOnly` and `SameSite=Lax`, and `Secure` everywhere but localhost
  - revocable through `session_version`
- **CSRF:** same-origin middleware refuses cross-site `POST`/`PUT`/`PATCH`/`DELETE`, and sign-out ignores cross-site
  requests.
- **Bodies:** `/api` requests over 64 KB are refused before parsing (`/api/webhooks/` is exempt: webhooks verify their
  own signature).
- **Redirects:** every post-sign-in redirect must be a path on this site (`utils/internal-path.ts`).
- **Headers:** `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, HSTS and a restrictive
  `Permissions-Policy`; `noindex` on `/api/**` (`routeRules` in `nuxt.config.ts`).
- **CSP:** not set by default, because a wrong CSP breaks pages silently. To add one, put a `Content-Security-Policy`
  header on `/**` in `routeRules`. Start with `Content-Security-Policy-Report-Only` and `default-src 'self'`, plus the
  Google Fonts hosts the template loads (`fonts.googleapis.com` for styles, `fonts.gstatic.com` for fonts), then
  enforce it once the reports are clean.
- **Environment:** `NUXT_APP_ENV` must be set explicitly. Unset is neither production nor a developer machine.
- **Rate limits:** sign-in codes, password attempts and address lookups are each limited inside the same SQL statement
  that records them, so a burst of parallel requests cannot slip past a limit. Per-IP limits need Cloudflare in front
  (they read `CF-Connecting-IP`) and do nothing under `npm run dev`.
- **Sign-in codes:** stored hashed, good for 15 minutes and 5 guesses, and tied to the browser that asked for them by an
  `httpOnly` cookie. Nobody else can guess at a code or use up its attempts. The code must be typed into the same
  browser that requested it; reading the email on another device is fine.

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
├── scripts/                      # setup, dev, deploy, migrate, backup/restore, help; lib/ = catalog and --help
├── server/
│   ├── api/auth/                 # google, callback, email/{request,verify}, password/login, session, logout, test-login
│   ├── api/account/              # PATCH name, POST password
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

**`wrangler.toml not found`**: run `npm run setup`.

**`port 8787 is already in use`**: another Wrangler is running, and `npm run dev` stops rather than fight it. Find it
with `lsof -i :8787` and stop it.

**My change doesn't show up**: `wrangler dev` serves the build. Stop `npm run dev` and start it again.

**Sign-in fails for everyone locally**: `NUXT_SESSION_SECRET` is empty in `.dev.vars`. Run `npm run setup`, then restart.

**"Google sign-in is not set up for this site yet"**: `NUXT_GOOGLE_CLIENT_ID` is empty. Sign in by email code, or add
the Google client ([Authentication setup](#authentication-setup)).

**OAuth `redirect_uri_mismatch`, or a 400 at `/api/auth/callback`**: the URI registered in Google must exactly match
`http://localhost:8787/api/auth/callback` or `https://YOUR_DOMAIN/api/auth/callback`, with no trailing slash. With
`custom_domain = true`, also check that `NUXT_OAUTH_REDIRECT_ORIGIN` is set.

**"Admin accounts sign in with Google"** (production): expected. Sign out and use **Continue with Google**.

**Signed out after a deploy or restart**: `NUXT_SESSION_SECRET` changed.

**No code arrives**: locally, the code is on the page and in the terminal. In production, see
[Troubleshooting email](#troubleshooting-email).

**`D1 binding app_db not available`**: `binding` in `wrangler.toml` must be `"app_db"`.

**`npm run test:api` says the server isn't ready**: start `npm run test:serve` in another terminal first. "Another test
run already owns the test server" means a run is in progress, or a killed run left a lock: `npm run test:unlock`.

**Build warning "Duplicated imports useAppConfig"**: a known Nuxt 4 + Cloudflare quirk, filtered in `nuxt.config.ts`.
It's harmless.

**`postinstall` fails**: run `npm install` again once `@cloudflare/unenv-preset` is installed.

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
