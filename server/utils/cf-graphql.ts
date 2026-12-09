// Client for Cloudflare's GraphQL Analytics API, used by d1-analytics.ts (the Database
// Performance page). Bearer-token auth; failures come back as a reason, never a throw.
export interface CfGraphqlConfig {
  cloudflareAccountId?: string
  cloudflareApiToken?: string
}

export const CF_GRAPHQL_ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql'

export type CfGraphqlFailure = 'credentials-missing' | 'permission-denied' | 'request-failed' | 'no-data'

export type CfGraphqlResult<T> = { ok: true; data: T } | { ok: false; reason: CfGraphqlFailure }

// Cloudflare returns authorization failures as HTTP 200 with a populated `errors` array
// (code "authz"), not as a 401/403 — so the body must be inspected, not just res.ok.
// Verified against the live API: an accountTag the token can't read yields
// 200 { data: null, errors: [{ message: "not authorized for that account", ... }] }.
export async function cfGraphqlQuery<T>(
  config: CfGraphqlConfig,
  query: string,
  variables: Record<string, unknown>,
): Promise<CfGraphqlResult<T>> {
  if (!config.cloudflareAccountId || !config.cloudflareApiToken) {
    return { ok: false, reason: 'credentials-missing' }
  }

  let res: Response
  try {
    res = await fetch(CF_GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.cloudflareApiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    })
  } catch {
    return { ok: false, reason: 'request-failed' }
  }

  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'permission-denied' }
  if (!res.ok) return { ok: false, reason: 'request-failed' }

  const body = (await res.json()) as { data?: T | null; errors?: { message?: string }[] | null }

  if (body.errors?.length) {
    const authz = body.errors.some((e) => /not authorized|authentication|permission/i.test(e.message ?? ''))
    return { ok: false, reason: authz ? 'permission-denied' : 'request-failed' }
  }
  if (!body.data) return { ok: false, reason: 'no-data' }
  return { ok: true, data: body.data }
}

// Thin `T | null` wrapper for callers that don't distinguish failure modes.
export async function cfGraphql<T>(
  config: CfGraphqlConfig,
  query: string,
  variables: Record<string, unknown>,
): Promise<T | null> {
  const result = await cfGraphqlQuery<T>(config, query, variables)
  return result.ok ? result.data : null
}
