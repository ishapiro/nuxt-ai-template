// Whether a request was sent by a page on another site — the shape of a cross-site request
// forgery. Browsers set Sec-Fetch-Site on every request; 'same-site' counts as foreign here on
// purpose, because SameSite=Lax cookies treat every subdomain of your domain as one site, so a
// page on staging.example.com could otherwise send production requests carrying production cookies.
// Without that header (an older browser) the Origin header is compared instead. A request with
// neither did not come from a web page — server-to-server calls, curl, the test suites — and
// carries no victim's cookies, so it is let through.
export function isCrossSiteRequest(headers: { secFetchSite?: string; origin?: string; host?: string }): boolean {
  const site = headers.secFetchSite?.toLowerCase()
  if (site) return site !== 'same-origin' && site !== 'none'
  if (!headers.origin || headers.origin === 'null') return headers.origin === 'null'
  try {
    return new URL(headers.origin).host !== headers.host
  } catch {
    return true
  }
}
