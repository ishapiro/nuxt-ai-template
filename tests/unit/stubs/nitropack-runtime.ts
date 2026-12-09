import type { H3Event } from 'h3'

// Unit tests run without a Nitro request, which is what the real useEvent throws on.
export function useEvent(): H3Event {
  throw new Error('No Nitro request context in unit tests')
}

export function useRuntimeConfig(_event?: H3Event): never {
  throw new Error('No Nitro runtime config in unit tests')
}
