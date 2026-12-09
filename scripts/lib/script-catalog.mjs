// What every `npm run` script is for, read by `npm run help` (scripts/help.mjs). Data only.
//
// tests/unit/script-help.test.ts fails when a package.json script has no entry here, or when an
// entry names a script that no longer exists — adding a script means describing it.

export const BADGES = {
  cloudflare: 'reaches Cloudflare (agents: ask before running)',
  'you-run': 'run by you, never by an agent',
  'needs-serve': 'needs npm run test:serve',
  destructive: 'overwrites a database',
}

export const SECTIONS = [
  {
    title: 'Start here',
    scripts: [
      { name: 'setup', summary: 'First-time local setup: create wrangler.toml and .dev.vars from the examples.', detail: 'Generates a session secret. Never overwrites an existing file or value. Local only.' },
      { name: 'help', summary: 'This screen: what every npm run script does.', detail: 'Every script also takes -- --help for its own usage. Words after -- show only the scripts matching all of them; -- --list prints one line per script.' },
    ],
  },
  {
    title: 'Develop',
    scripts: [
      { name: 'dev', summary: 'Run the app locally on :8787.', detail: 'Checks the port, migrates local D1, builds, starts Wrangler. Wrangler serves the built .output — re-run after edits.' },
    ],
  },
  {
    title: 'Build & lint',
    scripts: [
      { name: 'build', summary: 'Nuxt production build into .output/.' },
      { name: 'typecheck', summary: 'Run nuxt typecheck.' },
      { name: 'lint', summary: 'ESLint the whole repo.' },
      { name: 'lint:fix', summary: 'ESLint with --fix.' },
      { name: 'lockfile:check', summary: 'Fail if npm ci would reject package-lock.json.', detail: 'Run after any package-lock.json change; CI runs npm ci and fails on a stale lock.' },
    ],
  },
  {
    title: 'Deploy',
    scripts: [
      { name: 'deploy', summary: 'Build and deploy the Worker to PRODUCTION.', detail: 'Check pending migrations first: npm run db:migrate:check (exit 2 = pending).', badges: ['cloudflare', 'you-run'] },
    ],
  },
  {
    title: 'Database',
    scripts: [
      { name: 'db:generate', summary: 'Generate scratch SQL from schema.ts changes (drizzle-kit).', detail: 'Copy the DDL into a hand-written drizzle/migrations/NNNN_Name.sql ending in the tracker insert, then delete the scratch output. See .claude/skills/db-migration.' },
      { name: 'db:migrate', summary: 'Apply pending migrations to the LOCAL D1.' },
      { name: 'db:migrate:check', summary: 'Read-only: are production migrations pending?', detail: 'Exit 0 = none pending, 2 = pending, 1 = the check itself failed. Writes nothing.', badges: ['cloudflare'] },
      { name: 'db:migrate:remote', summary: 'Apply pending migrations to the PRODUCTION D1.', badges: ['cloudflare', 'you-run'] },
      { name: 'db:migrate:both', summary: 'Apply pending migrations locally, then to production.', badges: ['cloudflare', 'you-run'] },
      { name: 'db:backup', summary: 'Export the LOCAL D1 to db-backups/.' },
      { name: 'db:backup:remote', summary: 'Export the PRODUCTION D1 to db-backups/.', detail: 'D1 refuses queries while an export runs — expect a brief stall on a large database.', badges: ['cloudflare'] },
      { name: 'db:restore', summary: 'Restore a backup file into an EMPTY local D1 (add --remote for production).', badges: ['destructive'] },
      { name: 'db:set-admin', summary: 'Make an existing user an admin in the LOCAL D1.', detail: 'npm run db:set-admin -- you@example.com' },
      { name: 'db:studio', summary: 'Open Drizzle Studio on the local D1 SQLite file.', detail: 'Needs DRIZZLE_DB_URL; see -- --help.' },
      { name: 'db:tables', summary: 'List tables in the LOCAL D1.' },
      { name: 'db:users', summary: 'List users in the LOCAL D1.' },
    ],
  },
  {
    title: 'Tests',
    scripts: [
      { name: 'test:unit', summary: 'Jest unit tests (no server; about a second).' },
      { name: 'test:serve', summary: 'Build and serve the app on :8788 against the separate test D1.', detail: 'Leave it running in its own terminal for test:api and test:e2e.' },
      { name: 'test:api', summary: 'Jest API tests against test:serve.', badges: ['needs-serve'] },
      { name: 'test:e2e', summary: 'Playwright end-to-end tests against test:serve.', detail: 'Words after -- are passed to Playwright (e.g. -- --grep @mobile).', badges: ['needs-serve'] },
      { name: 'test:unlock', summary: 'Clear a stale test run lock left by a killed run.' },
    ],
  },
  {
    title: 'Install',
    scripts: [
      { name: 'postinstall', summary: 'Runs after npm install: patches @cloudflare/unenv-preset (removes sideEffects:false).', detail: 'Without it Wrangler floods the terminal with ignored-bare-import warnings.' },
    ],
  },
]
