const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i

// The unit an abuse throttle should count against. An IPv4 address is one subscriber. An IPv6
// subscriber is handed a whole /64 (2^64 addresses) and can use a fresh one on every request,
// so counting full IPv6 addresses is no limit at all: the network prefix is the subscriber.
// Anything that does not parse as IPv6 is returned unchanged rather than guessed at.
export function ipBucket(ip: string): string {
  const mapped = IPV4_MAPPED.exec(ip)
  if (mapped) return mapped[1]!
  if (!ip.includes(':')) return ip

  const halves = ip.split('::')
  if (halves.length > 2) return ip
  const groups = (part: string): string[] => (part ? part.split(':').flatMap(expandEmbeddedIpv4) : [])
  const head = groups(halves[0]!)
  const tail = halves.length === 2 ? groups(halves[1]!) : null
  const missing = 8 - head.length - (tail?.length ?? 0)
  if (tail ? missing < 1 : missing !== 0) return ip

  const full = tail ? [...head, ...Array<string>(missing).fill('0'), ...tail] : head
  if (!full.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return ip
  return `${full.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`
}

// "64:ff9b::192.0.2.1" ends in a dotted quad that stands for two 16-bit groups.
function expandEmbeddedIpv4(group: string): string[] {
  return group.includes('.') ? ['0', '0'] : [group]
}
