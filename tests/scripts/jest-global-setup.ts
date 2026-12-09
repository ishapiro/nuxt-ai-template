import { execSync } from 'node:child_process'
import { acquire } from './run-lock.mjs'
import { BASE_URL, readTestSecret, waitForServer } from './test-env.mjs'

export default async function globalSetup(): Promise<void> {
  const { ok, lastError } = await waitForServer(30_000, 'jest-setup')
  if (!ok) {
    throw new Error(
      `\n[jest-setup] Test server not ready after 30 s at ${BASE_URL} (${lastError}).\n` +
      '  → Run  npm run test:serve  in a separate terminal first.\n',
    )
  }
  if (!readTestSecret()) throw new Error('[jest-setup] No test secret — is the server on 8788 the one test:serve started?')

  // Before touching the shared database — refuses if a Playwright run owns it.
  acquire('jest (test:api)')
  execSync('node tests/scripts/seed.mjs', { stdio: 'inherit' })
}
