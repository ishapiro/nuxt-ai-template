// Whether a value taken from a URL or request body is a same-origin, root-relative path that
// is safe to hand to a redirect. A leading slash alone is not enough: '//evil.com' is
// protocol-relative and '/\evil.com' is the backslash form browsers normalise to it — both
// leave the site. Control characters are refused because browsers strip tabs and newlines
// from a URL before resolving it, which turns '/\t/evil.com' back into '//evil.com'.
export function isInternalPath(value: unknown): value is string {
  return typeof value === 'string'
    && value.startsWith('/')
    && !value.startsWith('//')
    && !value.startsWith('/\\')
    // eslint-disable-next-line no-control-regex -- control characters are the thing being refused
    && !/[\u0000-\u001f\u007f]/.test(value)
}

export function internalPathOr(value: unknown, fallback = '/'): string {
  return isInternalPath(value) ? value : fallback
}
