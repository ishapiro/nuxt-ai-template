import { execSync } from 'node:child_process'
import { acquire } from './run-lock.mjs'
import { BASE_URL, readTestSecret, waitForServer } from './test-env.mjs'

export default async function globalSetup(): Promise<void> {
  const { ok, lastError } = await waitForServer(30_000, 'e2e-setup')
  if (!ok) {
    throw new Error(
      `\n[e2e-setup] Test server not ready after 30 s at ${BASE_URL} (${lastError}).\n` +
      '  → Run  npm run test:serve  in a separate terminal first.\n',
    )
  }
  if (!readTestSecret()) throw new Error('[e2e-setup] No test secret — is the server on 8788 the one test:serve started?')
  acquire('playwright (test:e2e)')
  execSync('node tests/scripts/seed.mjs', { stdio: 'inherit' })
}
