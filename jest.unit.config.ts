import type { Config } from 'jest'

// Pure unit tests. Deliberately a separate config from jest.config.ts: that one boots a
// wrangler dev server and takes the shared run lock in globalSetup, which these tests do not
// need and must not wait for. `npm run test:unit` runs in about a second and is safe to run
// while an E2E suite holds the lock.
const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/unit/**/*.test.ts'],
  moduleNameMapper: { '^~/(.*)$': '<rootDir>/$1', '^nitropack/runtime$': '<rootDir>/tests/unit/stubs/nitropack-runtime.ts' },
  transform: {
    // Server code leans on Nitro auto-imports, which only `nuxt typecheck` declares; the
    // query-plan guard runs them with those globals installed (tests/unit/support/query-plan.ts).
    '^.+\\.ts$': ['ts-jest', { useESM: false, tsconfig: './tsconfig.test.json', diagnostics: { exclude: ['**/server/**'] } }],
  },
}

export default config
