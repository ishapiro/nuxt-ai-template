// One email-shape check for the app. Deliberately loose: a stricter pattern rejects real
// addresses, and the mail provider is the authority on deliverability.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Trimmed, lowercased address when it is well-formed; null otherwise. */
export function usableEmail(raw: unknown): string | null {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!email || !EMAIL_PATTERN.test(email)) return null
  return email
}
