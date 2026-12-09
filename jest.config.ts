import type { Config } from 'jest'

// API tests: real HTTP against the test server (`npm run test:serve`). Pure unit tests have
// their own config (jest.unit.config.ts) so they never wait on a server or the run lock.
const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/api/**/*.test.ts'],
  moduleNameMapper: { '^~/(.*)$': '<rootDir>/$1' },
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: false, tsconfig: './tsconfig.test.json' }],
  },
  setupFiles: ['./tests/scripts/jest-fetch-retry.ts'],
  globalSetup: './tests/scripts/jest-global-setup.ts',
  globalTeardown: './tests/scripts/jest-global-teardown.ts',
  testTimeout: 30_000,
}

export default config
