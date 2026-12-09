// Password rules, shared by the client forms and every server route that accepts one, so
// the inline hint and the server's rejection can never disagree.
//
// Aligned with NIST SP 800-63B §5.1.1.2: a length floor, a common-password blocklist, and
// nothing else. Deliberately absent are the composition rules (upper/lower/digit/symbol)
// and expiry that 800-63B says SHALL NOT be imposed — they push people toward P@ssw0rd1!
// without adding real entropy.

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 64

export type PasswordField = 'password' | 'confirmPassword' | 'currentPassword'

export const PASSWORD_MESSAGES = {
  required: 'Enter a password',
  tooShort: `Use at least ${PASSWORD_MIN} characters`,
  tooLong: `Use at most ${PASSWORD_MAX} characters`,
  tooCommon: 'That password is too common — pick something harder to guess',
  containsEmail: 'Don\'t use your email address as your password',
  tooFewDistinct: 'Use a few different characters',
  mismatch: 'The two passwords don\'t match',
  currentRequired: 'Enter your current password',
  currentWrong: 'Your current password isn\'t right',
} as const

// 800-63B requires screening against commonly-used passwords. A full breach corpus can't
// ship inside a Worker, so this is the head of the distribution — the passwords guessed
// first in any real credential-stuffing run. REPLACE: add your app's own name and variants.
const COMMON_PASSWORDS = new Set([
  '123456', '123456789', '12345678', 'password', 'qwerty', '1234567', '111111', '12345678910',
  '123123', 'abc123', '1234567890', 'password1', 'password123', 'qwerty123', 'iloveyou',
  '000000', 'monkey', 'dragon', 'letmein', 'baseball', 'football', 'welcome', 'welcome1',
  'welcome123', 'admin', 'admin123', 'administrator', 'login', 'passw0rd', 'p@ssw0rd',
  'p@ssword', 'qwertyuiop', 'sunshine', 'princess', 'superman', 'batman', 'trustno1',
  'starwars', 'whatever', 'zaq12wsx', 'qazwsx', '1qaz2wsx', 'asdfghjkl', 'zxcvbnm',
  'michael', 'jennifer', 'jordan23', 'shadow', 'master', 'hunter2', 'freedom', 'ninja',
  'access', 'flower', 'charlie', 'donald', 'lovely', 'chocolate', 'computer', 'internet',
  'samsung', 'google', 'facebook', 'linkedin', 'twitter', 'photoshop', 'default', 'changeme',
  'secret', 'letmein123', 'test1234', 'testtest', 'temppassword', 'temporary', 'newpassword',
  'mypassword', 'password12', 'password1234', 'passwordpassword', 'qwerty12345',
])

// 800-63B forbids truncation and requires spaces and Unicode be accepted, so this
// normalizes form only — it never trims. NFKC so a macOS-composed accent and a Windows
// decomposed one hash identically.
export function normalizePassword(password: string): string {
  return password.normalize('NFKC')
}

export function validatePassword(password: string, opts: { email?: string | null } = {}): string | null {
  const value = normalizePassword(password)
  if (!value) return PASSWORD_MESSAGES.required
  // Length is counted in code points, not UTF-16 units, so an emoji costs one character.
  const length = [...value].length
  if (length < PASSWORD_MIN) return PASSWORD_MESSAGES.tooShort
  if (length > PASSWORD_MAX) return PASSWORD_MESSAGES.tooLong

  const lowered = value.toLowerCase()
  if (COMMON_PASSWORDS.has(lowered)) return PASSWORD_MESSAGES.tooCommon

  const localPart = opts.email?.trim().toLowerCase().split('@')[0] ?? ''
  if (localPart.length >= 3 && lowered.includes(localPart)) return PASSWORD_MESSAGES.containsEmail

  if (new Set(lowered).size < 5) return PASSWORD_MESSAGES.tooFewDistinct

  return null
}

export function validatePasswordPair(
  password: string,
  confirm: string,
  opts: { email?: string | null } = {},
): Partial<Record<PasswordField, string>> {
  const errors: Partial<Record<PasswordField, string>> = {}
  const passwordError = validatePassword(password, opts)
  if (passwordError) errors.password = passwordError
  else if (normalizePassword(password) !== normalizePassword(confirm)) {
    errors.confirmPassword = PASSWORD_MESSAGES.mismatch
  }
  return errors
}
