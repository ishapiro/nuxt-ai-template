// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  // TS2589 guard — see composables/useApi.ts and doc/architecture.md → Client API calls.
  // Bare $fetch/useFetch in app code re-enters Nitro's route union and, once the app has enough
  // routes, blows TypeScript's per-expression instantiation ceiling. server/** is unaffected.
  {
    files: [
      'pages/**/*.vue',
      'components/**/*.vue',
      'layouts/**/*.vue',
      'composables/**/*.ts',
      'middleware/**/*.ts',
      'plugins/**/*.ts',
      'utils/**/*.ts',
      'app.vue',
    ],
    ignores: ['composables/useApi.ts'],
    rules: {
      'no-restricted-syntax': ['error',
        {
          selector: "CallExpression[callee.name='$fetch']",
          message: 'Use apiFetch() from composables/useApi.ts — bare $fetch reintroduces TS2589 (doc/architecture.md → Client API calls).',
        },
        {
          selector: "CallExpression[callee.name='useFetch'], CallExpression[callee.name='useLazyFetch']",
          message: 'Use useApiFetch() from composables/useApi.ts — see doc/architecture.md → Client API calls.',
        },
      ],
    },
  },
  // All mail leaves through sendEmail() in server/utils/email.ts, which owns the From address, the
  // development mock and error handling. A direct binding call anywhere else would skip them.
  {
    files: ['server/**/*.ts'],
    ignores: ['server/utils/email.ts'],
    rules: {
      'no-restricted-syntax': ['error',
        {
          selector: "MemberExpression[property.name='EMAIL']",
          message: 'Send mail through sendEmail() in server/utils/email.ts.',
        },
      ],
    },
  },
)
