import { isCrossSiteRequest } from '~/utils/cross-site-request'

describe('isCrossSiteRequest', () => {
  it.each(['same-origin', 'none', 'SAME-ORIGIN'])('lets Sec-Fetch-Site %s through', (secFetchSite) => {
    expect(isCrossSiteRequest({ secFetchSite, origin: 'https://evil.example', host: 'example.com' })).toBe(false)
  })

  it('refuses cross-site, and same-site (another *.example.com host such as staging)', () => {
    expect(isCrossSiteRequest({ secFetchSite: 'cross-site', host: 'example.com' })).toBe(true)
    expect(isCrossSiteRequest({ secFetchSite: 'same-site', origin: 'https://staging.example.com', host: 'example.com' })).toBe(true)
  })

  it('falls back to comparing Origin with Host when Sec-Fetch-Site is missing', () => {
    expect(isCrossSiteRequest({ origin: 'https://example.com', host: 'example.com' })).toBe(false)
    expect(isCrossSiteRequest({ origin: 'http://localhost:8788', host: 'localhost:8788' })).toBe(false)
    expect(isCrossSiteRequest({ origin: 'https://evil.example', host: 'example.com' })).toBe(true)
    expect(isCrossSiteRequest({ origin: 'https://staging.example.com', host: 'example.com' })).toBe(true)
    expect(isCrossSiteRequest({ origin: 'null', host: 'example.com' })).toBe(true)
    expect(isCrossSiteRequest({ origin: 'not a url', host: 'example.com' })).toBe(true)
  })

  it('lets through a request that no web page sent', () => {
    expect(isCrossSiteRequest({ host: 'example.com' })).toBe(false)
  })
})
