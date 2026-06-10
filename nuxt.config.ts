// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-20',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss'],
  app: {
    head: {
      meta: [
        // REPLACE: Update with your app name and description
        { name: 'description', content: 'REPLACE_APP_DESCRIPTION' },
        { property: 'og:site_name', content: 'REPLACE_APP_NAME' },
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
    // REPLACE: Change 'app_session' to something unique to your app (e.g. 'myapp_session')
    sessionCookieName: 'app_session',
    sessionMaxAge: 60 * 60 * 24 * 7, // 7 days in seconds
    // Set to 'development' in .dev.vars; leave blank (defaults to 'production') in prod
    appEnv: 'production',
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
