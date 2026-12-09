import { release } from './run-lock.mjs'

export default async function globalTeardown(): Promise<void> {
  release('playwright (test:e2e)')
}
