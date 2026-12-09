// The Worker bindings this app reads from event.context.cloudflare.env. Kept as `unknown` and
// narrowed where used (server/utils/db/index.ts, server/utils/email.ts): the precise binding
// types come from `wrangler types`, which needs a real wrangler.toml.
declare module 'h3' {
  interface H3EventContext {
    cloudflare?: {
      env?: {
        app_db?: unknown
        EMAIL?: unknown
      }
    }
  }
}

export {}
