// The pure half of the download guard (`safe-fetch.service.ts`): which links and which addresses a server-side download may touch. No I/O here.

const MAX_URL_LENGTH = 2000;

// eslint-disable-next-line no-control-regex -- refusing control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Only the characters an address is written with, so `a@1.2.3.4` or `1.2.3.4/x` never reach the URL parser as an "address". */
const ADDRESS_TEXT = /^[0-9a-fx.:[\]]{2,100}$/i;

/** Address ranges that are never public (IPv4 as `a.b.c.d/bits`). */
const BLOCKED_V4: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const v4Int = (p: readonly number[]) => ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;

const BLOCKED_V4_INT = BLOCKED_V4.map(([base, bits]) => ({
  base: v4Int(base.split('.').map(Number)),
  mask: (~0 << (32 - bits)) >>> 0,
}));

function v4Public(parts: readonly number[]): boolean {
  const n = v4Int(parts);
  return !BLOCKED_V4_INT.some((r) => (n & r.mask) >>> 0 === r.base);
}

/** Eight 16 bit groups of an IPv6 text as `new URL` writes it (hex groups, one `::`), or null. */
function v6Groups(text: string): number[] | null {
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const read = (s: string) => (s === '' ? [] : s.split(':'));
  const head = read(halves[0]);
  const tail = halves.length === 2 ? read(halves[1]) : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  const groups = all.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return groups.length === 8 && groups.every((g) => !Number.isNaN(g)) ? groups : null;
}

const embedded = (hi: number, lo: number) => v4Public([hi >> 8, hi & 255, lo >> 8, lo & 255]);

function v6Public(g: readonly number[]): boolean {
  const zeros = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  // ::/96 (unspecified, loopback, the deprecated IPv4 compatible form): never public
  if (zeros(0, 5) && g[5] === 0) return false;
  // ::ffff:a.b.c.d (mapped) and ::ffff:0:a.b.c.d (translated): the IPv4 inside decides
  if (zeros(0, 4) && ((g[4] === 0 && g[5] === 0xffff) || (g[4] === 0xffff && g[5] === 0)))
    return embedded(g[6], g[7]);
  // 64:ff9b::/96 (NAT64): the IPv4 inside decides; 64:ff9b:1::/48 is local use
  if (g[0] === 0x64 && g[1] === 0xff9b) return zeros(2, 6) ? embedded(g[6], g[7]) : false;
  // only global unicast 2000::/3 can be public
  if (g[0] < 0x2000 || g[0] > 0x3fff) return false;
  if (g[0] === 0x2001 && (g[1] < 0x200 || g[1] === 0xdb8)) return false; // protocol assignments (Teredo ...), documentation
  if (g[0] === 0x3fff && g[1] < 0x1000) return false; // documentation 3fff::/20
  if (g[0] === 0x2002) return embedded(g[1], g[2]); // 6to4: the IPv4 inside decides
  return true;
}

/** The hostname `new URL` would use for `text`, so every spelling of an IPv4 (`2130706433`, `0x7f000001`, `017700000001`, `127.1`) is read the way a connection would. */
function hostnameOf(text: string): string | null {
  const bare = text.startsWith('[') && text.endsWith(']') ? text.slice(1, -1) : text;
  try {
    return new URL(`https://${bare.includes(':') ? `[${bare}]` : bare}/`).hostname;
  } catch {
    return null;
  }
}

/**
 * True only for an IPv4 or IPv6 address (any spelling) that is on the public internet. Anything that is not an address at all (a name,
 * an empty text, a zone id) is false: callers resolve names first.
 */
export function isPublicAddress(ip: string): boolean {
  if (typeof ip !== 'string' || !ADDRESS_TEXT.test(ip.trim())) return false;
  const host = hostnameOf(ip.trim());
  if (!host) return false;
  if (host.startsWith('[')) {
    const g = v6Groups(host.slice(1, -1));
    return g !== null && v6Public(g);
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  return m !== null && v4Public([Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
}

/**
 * The URL when it is safe to fetch: https, at most 2000 characters, no control characters, no user name or password, port 443 only, and a host that
 * is either a real name or a public address (never an IP literal in a blocked range, never `localhost` or a name with no dot). Else null.
 */
export function parseSafeUrl(raw: string): URL | null {
  if (
    typeof raw !== 'string' ||
    raw.length === 0 ||
    raw.length > MAX_URL_LENGTH ||
    CONTROL.test(raw)
  )
    return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname;
  if (!host || host.endsWith('.localhost') || host === 'localhost') return null;
  // an address literal: `new URL` has already turned every IPv4 spelling into dotted decimal
  if (host.startsWith('[') || /^[\d.]+$/.test(host)) return isPublicAddress(host) ? url : null;
  return host.includes('.') ? url : null;
}

/** The host (any case, an optional trailing dot) is one of `hosts`: an exact name, or `*.suffix` for any subdomain of it (not the bare suffix itself). */
export function hostAllowed(host: string, hosts: readonly string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h) return false;
  return hosts.some((entry) => {
    const p = entry.toLowerCase();
    if (!p.startsWith('*.')) return h === p;
    const suffix = p.slice(1);
    return suffix.length > 1 && h.length > suffix.length && h.endsWith(suffix);
  });
}
