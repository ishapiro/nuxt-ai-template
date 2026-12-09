import { ipBucket } from '~/utils/ip-bucket'

// Every per-IP throttle keys on this value (server/utils/request-ip.ts). If two addresses in
// one subscriber's /64 ever produce different buckets, each limit becomes per-request.
describe('ipBucket', () => {
  it('leaves IPv4 alone', () => {
    expect(ipBucket('203.0.113.7')).toBe('203.0.113.7')
  })

  it('unwraps an IPv4-mapped address to the IPv4 it carries', () => {
    expect(ipBucket('::ffff:203.0.113.7')).toBe('203.0.113.7')
  })

  it('puts every address in one /64 into the same bucket', () => {
    const bucket = ipBucket('2001:db8:abcd:12:1111:2222:3333:4444')
    expect(bucket).toBe('2001:db8:abcd:12::/64')
    expect(ipBucket('2001:db8:abcd:12::1')).toBe(bucket)
    expect(ipBucket('2001:0db8:ABCD:0012:ffff:ffff:ffff:ffff')).toBe(bucket)
  })

  it('separates neighbouring /64s', () => {
    expect(ipBucket('2001:db8:abcd:13::1')).not.toBe(ipBucket('2001:db8:abcd:12::1'))
  })

  it('expands a leading or short :: correctly', () => {
    expect(ipBucket('::1')).toBe('0:0:0:0::/64')
    expect(ipBucket('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(ipBucket('2001:db8:1:2:3:4:5::')).toBe('2001:db8:1:2::/64')
  })

  it('handles a trailing embedded IPv4', () => {
    expect(ipBucket('64:ff9b::192.0.2.1')).toBe('64:ff9b:0:0::/64')
  })

  it.each(['not-an-ip', '2001:db8:::1', '1:2:3:4:5:6:7:8:9', '2001:db8:zzzz::1', '1:2:3'])(
    'returns unparseable input unchanged: %s',
    (value) => {
      expect(ipBucket(value)).toBe(value)
    },
  )
})
