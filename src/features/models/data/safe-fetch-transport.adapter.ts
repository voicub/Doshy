import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';
import type { RawReply, RawRequest } from './safe-fetch.service';

/** Every address a name resolves to (IPv4 and IPv6). */
export async function dnsLookup(host: string): Promise<string[]> {
  return (await lookup(host, { all: true })).map((a) => a.address);
}

/**
 * One https GET to `req.address` and nowhere else: the connection's own lookup answers with that address only, so the name is never resolved a
 * second time (DNS rebinding safe). TLS still checks the certificate against the real host name. No agent (no reuse), no cookies, no redirects.
 */
export function httpsRequest(req: RawRequest): Promise<RawReply> {
  const { url, address } = req;
  const family = address.includes(':') ? 6 : 4;
  const pinned: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
  const isLiteral = url.hostname.startsWith('[') || /^[\d.]+$/.test(url.hostname);
  const { promise, resolve, reject } = Promise.withResolvers<RawReply>();
  const r = request(
    {
      protocol: 'https:',
      hostname: isLiteral ? address : url.hostname,
      port: 443,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      headers: req.headers,
      agent: false,
      servername: isLiteral ? undefined : url.hostname,
      lookup: pinned,
      signal: req.signal,
    },
    (res) => {
      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(res.headers)) headers[k] = Array.isArray(v) ? v.join(', ') : v;
      res.on('error', () => undefined); // an unread reply that is cut off (we stop on purpose) must not throw; a reader still sees the error
      resolve({ status: res.statusCode ?? 0, headers, body: res });
    },
  );
  r.on('error', reject);
  r.end();
  return promise;
}
