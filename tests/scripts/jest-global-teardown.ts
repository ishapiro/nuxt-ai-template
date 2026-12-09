import { release } from './run-lock.mjs'

export default async function globalTeardown(): Promise<void> {
  release('jest (test:api)')
}
