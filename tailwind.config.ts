import type { Config } from 'tailwindcss'
import tailwindTypography from '@tailwindcss/typography'

export default {
  content: ['./components/**/*.vue', './layouts/**/*.vue', './pages/**/*.vue', './app.vue'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Source Sans 3"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
      maxWidth: {
        reading: '65ch',
        content: '48rem',
        wide: '64rem',
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      typography: (theme: (key: string) => any) => ({
        DEFAULT: {
          css: {
            fontFamily: theme('fontFamily.sans').join(','),
            color: theme('colors.slate.800'),
            maxWidth: '65ch',
            lineHeight: '1.6',
            'h1, h2, h3, h4': {
              fontFamily: theme('fontFamily.sans').join(','),
              color: theme('colors.slate.900'),
              fontWeight: '700',
            },
            a: {
              color: theme('colors.blue.600'),
              textDecoration: 'underline',
              fontWeight: '500',
              '&:hover': { color: theme('colors.blue.800') },
            },
            code: {
              fontSize: '0.95em',
              backgroundColor: theme('colors.slate.100'),
              padding: '0.15em 0.25em',
              borderRadius: theme('borderRadius.sm'),
            },
            'pre code': {
              backgroundColor: 'transparent',
              padding: 0,
            },
          },
        },
      }),
    },
  },
  plugins: [tailwindTypography],
} satisfies Config
