<template>
  <div class="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
    <div class="w-full max-w-sm">
      <div class="overflow-hidden rounded-2xl border border-slate-200 border-t-4 border-t-blue-600 bg-white shadow-sm">
        <div class="p-8">
        <div class="text-center">
          <!-- REPLACE: Update heading and sub-text for your app -->
          <h1 class="text-2xl font-bold text-slate-900">Sign in or create an account</h1>
          <p class="mt-2 text-sm text-slate-500">
            A Gmail or Google Workspace address is the smoothest way in — one tap, nothing to type.
            Any other email works too.
          </p>
        </div>

        <div class="mt-8">
          <a
            :href="googleAuthHref"
            class="inline-flex w-full items-center justify-center gap-3 rounded-xl bg-blue-600 px-6 py-3 text-base font-medium text-white hover:bg-blue-700 active:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
          >
            <svg class="h-5 w-5 shrink-0" viewBox="0 0 48 48" fill="none">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            Continue with Google
          </a>
        </div>

        <div v-if="errorMessage" class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {{ errorMessage }}
        </div>

        <!-- Divider -->
        <div class="my-6 flex items-center gap-3">
          <span class="h-px flex-1 bg-slate-200" />
          <span class="text-xs font-medium uppercase tracking-wide text-slate-400">or</span>
          <span class="h-px flex-1 bg-slate-200" />
        </div>

        <!-- Email code login -->
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Sign in with your email address</h2>

          <form v-if="emailStage === 'entry'" class="mt-3 space-y-3" @submit.prevent="submitEmail(false)">
            <input
              v-model="email"
              data-test="email-input"
              aria-label="Email address"
              type="email"
              autocomplete="email"
              inputmode="email"
              placeholder="you@example.com"
              class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
            <button
              type="submit"
              data-test="email-continue"
              :disabled="emailBusy || !email.trim()"
              class="min-h-[44px] w-full touch-manipulation rounded-xl bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {{ emailBusy ? 'Checking…' : 'Continue' }}
            </button>
            <p data-test="email-code-notice" class="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              No password? No problem. When you press Continue, we email you a 6-character code.
              Open that email, type the code into the box that appears here, and you're signed in.
              Use an email address you can open right now.
            </p>
          </form>

          <form v-else-if="emailStage === 'signin'" class="mt-3 space-y-3" @submit.prevent="signInWithPassword">
            <p class="text-xs text-slate-500">
              Signing in as <span class="font-medium text-slate-800">{{ email }}</span>
            </p>
            <input
              v-model="signInPassword"
              data-test="email-password-input"
              aria-label="Password"
              type="password"
              autocomplete="current-password"
              placeholder="Your password"
              class="min-h-[44px] w-full touch-manipulation rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
            <button
              type="submit"
              data-test="email-signin"
              :disabled="emailBusy || !signInPassword"
              class="min-h-[44px] w-full touch-manipulation rounded-xl bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {{ emailBusy ? 'Signing in…' : 'Sign in' }}
            </button>
            <button
              type="button"
              data-test="email-use-code"
              :disabled="emailBusy"
              class="min-h-[44px] w-full touch-manipulation rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              @click="submitEmail(true)"
            >
              Forgot it? Email me a code instead
            </button>
            <button
              type="button"
              data-test="email-restart"
              class="min-h-[44px] w-full touch-manipulation text-xs font-medium text-slate-500 hover:text-slate-700"
              @click="resetEmail"
            >
              Use a different email address
            </button>
          </form>

          <div v-else-if="emailStage === 'google'" class="mt-3 space-y-3">
            <p class="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
              <span class="font-medium">{{ email }}</span> is a Google account, so we sent you to Google
              to sign in.
            </p>
            <a
              :href="googleHintHref"
              data-test="email-google-continue"
              class="inline-flex min-h-[44px] w-full touch-manipulation items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700"
            >
              Continue with Google
            </a>
            <button
              type="button"
              data-test="email-force-code"
              :disabled="emailBusy"
              class="min-h-[44px] w-full touch-manipulation text-xs font-medium text-slate-500 hover:text-slate-700 disabled:opacity-50"
              @click="submitEmail(true)"
            >
              Google not working? Email me a code instead
            </button>
          </div>

          <form v-else-if="emailStage === 'set-password'" class="mt-3 space-y-3" @submit.prevent="submitNewPassword">
            <p data-test="email-password-intro" class="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              You're signed in. Set a password now and next time you can sign in with just your email
              and password — no code to wait for.
            </p>
            <SetPasswordFields
              v-model="newPassword"
              v-model:confirm="confirmPassword"
              :errors="passwordErrors"
              :busy="emailBusy"
              id-prefix="email-password"
            />
            <button
              type="submit"
              data-test="email-password-submit"
              :disabled="emailBusy || !newPassword || !confirmPassword"
              class="min-h-[44px] w-full touch-manipulation rounded-xl bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {{ emailBusy ? 'Saving…' : 'Save password & continue' }}
            </button>
            <button
              v-if="passwordMode === 'offered'"
              type="button"
              data-test="email-password-skip"
              :disabled="emailBusy"
              class="min-h-[44px] w-full touch-manipulation text-xs font-medium text-slate-500 hover:text-slate-700 disabled:opacity-50"
              @click="finishEmailLogin"
            >
              Not now — keep using emailed codes
            </button>
          </form>

          <form v-else class="mt-3 space-y-3" @submit.prevent="verifyEmailCode">
            <EmailCodeStep
              v-model="emailCode"
              :email="email"
              :dev-code="emailDevCode"
              :error="emailCodeError"
              :busy="emailBusy"
              input-id="login-email-code"
              @resend="submitEmail(true)"
            />
            <button
              type="submit"
              data-test="email-verify"
              :disabled="emailBusy || !emailCode.trim()"
              class="min-h-[44px] w-full touch-manipulation rounded-xl bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {{ emailBusy ? 'Verifying…' : 'Verify & sign in' }}
            </button>
            <button
              type="button"
              data-test="email-restart"
              class="min-h-[44px] w-full touch-manipulation text-xs font-medium text-slate-500 hover:text-slate-700"
              @click="resetEmail"
            >
              Use a different email address
            </button>
          </form>

          <p v-if="emailError" data-test="email-error" class="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {{ emailError }}
          </p>
        </div>

        <p class="mt-6 text-center text-xs text-slate-400">
          By signing in you agree to our
          <NuxtLink to="/terms" class="underline hover:text-slate-600">Terms</NuxtLink>
          and
          <NuxtLink to="/privacy" class="underline hover:text-slate-600">Privacy Policy</NuxtLink>.
        </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage, apiFieldErrors } from '~/utils/api-error'
import { internalPathOr } from '~/utils/internal-path'
import { usableEmail } from '~/utils/email-address'
import { validatePasswordPair, type PasswordField } from '~/utils/password-policy'

useHead({ title: 'Sign in' })

const route = useRoute()

// Assigned to window.location after a successful sign-in, so it must not be able to leave
// the site: '/login?redirect=//evil.com' is otherwise a ready-made phishing link.
const redirectParam = computed(() => internalPathOr(route.query.redirect))

const googleAuthHref = computed(() =>
  `/api/auth/google?redirect=${encodeURIComponent(redirectParam.value)}`,
)

const errorMessages: Record<string, string> = {
  no_code: 'Google did not return an authorization code. Please try again.',
  token_exchange_failed: 'Could not complete sign-in with Google. Please try again.',
  userinfo_failed: 'Could not retrieve your Google profile. Please try again.',
  missing_profile: 'Your Google account is missing required information.',
  access_denied: 'Sign-in was cancelled. Please try again.',
  state_mismatch: 'That sign-in link had expired or was opened in a different browser. Please try again.',
  email_unverified: 'Google has not verified that email address yet. Verify it with Google, or sign in with an emailed code.',
  account_disabled: 'This account has been disabled.',
  google_account_changed: 'This email address is already linked to a different Google account. Sign in with an emailed code instead, or ask an administrator for help.',
  google_not_configured: 'Google sign-in is not set up for this site yet. Enter your email address below instead.',
}

const errorMessage = computed(() => {
  const error = route.query.error as string | undefined
  if (!error) return null
  return errorMessages[error] ?? 'Sign-in failed. Please try again.'
})

// Email login is progressive: the address alone decides the next step. An account with a
// password gets 'signin'; anything else gets a mailed code, followed by 'set-password' so
// the next visit can take the fast path.
type EmailStage = 'entry' | 'google' | 'signin' | 'code' | 'set-password'
type PasswordMode = 'required' | 'offered' | 'none'

interface EmailRequestResponse {
  mode: 'google' | 'code' | 'password'
  authUrl?: string
  devCode?: string
}

interface EmailVerifyResponse {
  ok: boolean
  password: { mode: PasswordMode }
}

const emailStage = ref<EmailStage>('entry')
// A link to /login?email=… can pre-fill the address.
const email = ref(usableEmail(typeof route.query.email === 'string' ? route.query.email : '') ?? '')
const emailCode = ref('')
const emailDevCode = ref('')
const emailBusy = ref(false)
const emailError = ref('')
const emailCodeError = ref('')
const googleHintHref = ref('')
const signInPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordErrors = ref<Partial<Record<PasswordField, string>>>({})
const passwordMode = ref<PasswordMode>('required')

function finishEmailLogin() {
  // Full-page navigation (not SPA) so AppNav re-fetches the session and shows the
  // signed-in state — matching the Google redirect flow.
  window.location.href = redirectParam.value
}

async function signInWithPassword() {
  emailError.value = ''
  emailBusy.value = true
  try {
    await apiFetch('/api/auth/password/login', {
      method: 'POST',
      body: { email: email.value.trim(), password: signInPassword.value },
    })
    finishEmailLogin()
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<'password' | 'email'>(err)
    emailError.value = fieldErrors.password ?? fieldErrors.email
      ?? apiErrorMessage(err, 'Could not sign you in. Please try again.')
  } finally {
    emailBusy.value = false
  }
}

async function submitNewPassword() {
  passwordErrors.value = {}
  emailError.value = ''
  const localErrors = validatePasswordPair(newPassword.value, confirmPassword.value, { email: email.value })
  if (Object.keys(localErrors).length) {
    passwordErrors.value = localErrors
    return
  }
  emailBusy.value = true
  try {
    await apiFetch('/api/account/password', {
      method: 'POST',
      body: { password: newPassword.value, confirmPassword: confirmPassword.value },
    })
    finishEmailLogin()
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<PasswordField>(err)
    if (Object.keys(fieldErrors).length) passwordErrors.value = fieldErrors
    else emailError.value = apiErrorMessage(err, 'Could not save your password. Please try again.')
  } finally {
    emailBusy.value = false
  }
}

// force skips the Google-hosted check — used by the "Google not working" escape hatch and
// by the resend button, so a domain re-check can't bounce someone mid-flow.
async function submitEmail(force: boolean) {
  emailError.value = ''
  emailCodeError.value = ''
  emailBusy.value = true
  try {
    const res = await apiFetch<EmailRequestResponse>('/api/auth/email/request', {
      method: 'POST',
      body: { email: email.value.trim(), force, redirect: redirectParam.value },
    })
    if (res.mode === 'google' && res.authUrl) {
      googleHintHref.value = res.authUrl
      emailStage.value = 'google'
      window.location.href = res.authUrl
      return
    }
    // The account already holds a password — nothing was mailed, so ask for it.
    if (res.mode === 'password') {
      emailStage.value = 'signin'
      return
    }
    emailDevCode.value = res.devCode ?? ''
    emailStage.value = 'code'
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<'email'>(err)
    emailError.value = fieldErrors.email ?? apiErrorMessage(err, 'Could not send the code. Please try again.')
  } finally {
    emailBusy.value = false
  }
}

async function verifyEmailCode() {
  emailError.value = ''
  emailCodeError.value = ''
  emailBusy.value = true
  try {
    const res = await apiFetch<EmailVerifyResponse>('/api/auth/email/verify', {
      method: 'POST',
      body: { email: email.value.trim(), code: emailCode.value.trim() },
    })
    passwordMode.value = res.password.mode
    // Already has a password — nothing to ask for, go straight in.
    if (res.password.mode === 'none') {
      finishEmailLogin()
      return
    }
    emailStage.value = 'set-password'
  } catch (err: unknown) {
    const fieldErrors = apiFieldErrors<'code' | 'email'>(err)
    if (fieldErrors.code) emailCodeError.value = fieldErrors.code
    else emailError.value = fieldErrors.email ?? apiErrorMessage(err, 'Could not verify the code. Please try again.')
  } finally {
    emailBusy.value = false
  }
}

function resetEmail() {
  emailStage.value = 'entry'
  emailCode.value = ''
  signInPassword.value = ''
  emailError.value = ''
  emailCodeError.value = ''
  passwordErrors.value = {}
}
</script>
