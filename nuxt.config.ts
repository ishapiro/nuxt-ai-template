import { UNSET_APP_ENV } from './utils/app-env'

// REPLACE these two: they name the app everywhere — nav, footer, page titles, meta tags and
// every email (read at runtime as useRuntimeConfig().public.appName).
const APP_NAME = 'App Name'
const APP_DESCRIPTION = 'A short description of what this app does.'

const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',
  devtools: { enabled: true },
  // Tests are typechecked by ts-jest via tsconfig.test.json (which provides jest globals);
  // exclude them from `nuxt typecheck` so its scope is app code only.
  typescript: {
    tsConfig: {
      exclude: ['../tests'],
    },
  },
  modules: ['@nuxtjs/tailwindcss', '@nuxt/eslint'],
  // Default is hourly. A tab left open across a deploy runs the old bundle against the new API
  // (plugins/build-update.client.ts reloads on the next navigation).
  experimental: { checkOutdatedBuildInterval: 5 * 60 * 1000 },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: APP_NAME,
      meta: [
        { name: 'description', content: APP_DESCRIPTION },
        { property: 'og:site_name', content: APP_NAME },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&display=swap',
        },
      ],
    },
  },
  css: ['~/assets/css/main.css'],
  routeRules: {
    // Any JSON URL a page links to and a crawler follows anyway stays out of search results.
    '/api/**': { headers: { 'X-Robots-Tag': 'noindex' } },
    // No Content-Security-Policy by default: its host lists are app-specific (README → Security
    // defaults explains how to add one).
    '/**': {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Permissions-Policy': PERMISSIONS_POLICY,
      },
    },
  },
  runtimeConfig: {
    // The app's canonical origin for Google OAuth redirect_uri construction.
    // Set via NUXT_OAUTH_REDIRECT_ORIGIN in .dev.vars (local) and in wrangler.toml's
    // [vars] block (production). Required whenever [[routes]] uses custom_domain = true
    // (the default production pattern in wrangler.toml.example) — without it,
    // getRequestURL(event).origin resolves to the wrong host/scheme and Google OAuth
    // fails with redirect_uri_mismatch. If you removed [[routes]]/[vars] because you
    // have no custom domain, this can be left blank.
    oauthRedirectOrigin: '',
    googleClientId: '',
    googleClientSecret: '',
    sessionSecret: '',
    // Optional: rename if two apps share a hostname. The readable indicator cookie is
    // AUTH_INDICATOR_COOKIE in server/utils/session.ts and plugins/session-keepalive.client.ts.
    sessionCookieName: 'app_session',
    sessionMaxAge: 60 * 60 * 24 * 7, // 7 days in seconds; renewed on use (server/utils/session.ts)
    // NUXT_APP_ENV: 'development' in .dev.vars, 'test' under test:serve, 'production' in
    // wrangler.toml [vars]. A deployment that forgets it is treated as neither production nor a
    // developer machine (utils/app-env.ts).
    appEnv: UNSET_APP_ENV,
    // NUXT_EMAIL_FROM: the verified sender for Cloudflare Email Sending, e.g. "no-reply@example.com".
    emailFrom: '',
    // NUXT_EMAIL_MOCK=true: log mail to the console instead of sending it. Honoured only on a
    // developer machine (development/test); production always sends (server/utils/email.ts).
    emailMock: false,
    // NUXT_TEST_LOGIN_SECRET: enables /api/auth/test-login for the test suites. Local only.
    testLoginSecret: '',
    // Cloudflare analytics for /admin/database (README → Database Performance page). Optional.
    cloudflareApiToken: '',
    cloudflareAccountId: '',
    cloudflareD1DatabaseId: '',
    public: {
      appName: APP_NAME,
    },
  },
  vite: {
    build: {
      rollupOptions: {
        onwarn(warning, warn) {
          // nuxt:module-preload-polyfill doesn't emit sourcemaps — warning is harmless.
          if (warning.plugin === 'nuxt:module-preload-polyfill') return
          warn(warning)
        },
      },
    },
  },
  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      // Use root wrangler.toml so local D1 lives in .wrangler/ and persists across builds.
      deployConfig: false,
    },
    imports: {
      warn: (msg: string) => {
        // Suppress the harmless "Duplicated imports useAppConfig" warning from unimport.
        // Root cause: a Nuxt 4 + unenv-preset interaction; safe to ignore.
        if (msg.includes('Duplicated imports "useAppConfig"')) return
        console.warn(msg)
      },
    },
  },
  tailwindcss: {},
})
