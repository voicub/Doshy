import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSafeFetch,
  SafeFetchService,
  type RawReply,
  type RawRequest,
} from '@/features/models/data/safe-fetch.service';
import type { Failure } from '@/features/models/domain/model-library.model';
import type { SafeGetOptions, SafeGetReply } from '@/features/models/domain/safe-fetch.service.interface';
import { FakeSourceEnv } from './source-env.fake';

const PUBLIC = '93.184.216.34';
const UA = 'Doshy/test (+https://example.test; 3D model finder)';
const bytes = (...n: number[]) => new Uint8Array(n);

async function* chunks(parts: Uint8Array[]): AsyncGenerator<Uint8Array> {
  for (const p of parts) yield p;
}

const reply = (over: Partial<RawReply> & { parts?: Uint8Array[] } = {}): RawReply => ({
  status: 200,
  headers: { 'content-type': 'model/gltf-binary' },
  body: chunks(over.parts ?? [bytes(1, 2, 3)]),
  ...over,
});

const redirect = (to: string, status = 302): RawReply => reply({ status, headers: { location: to }, parts: [] });

/** A fetch on fake DNS and a fake transport; `answer` gets every request in order. */
function harness(
  answer: (req: RawRequest, n: number) => RawReply | Promise<RawReply>,
  dns: Record<string, string[][] | string[]> = {},
) {
  const requests: RawRequest[] = [];
  const lookups: string[] = [];
  const f = createSafeFetch({
    userAgent: UA,
    lookup: async (host) => {
      lookups.push(host);
      const entry = dns[host] ?? [PUBLIC];
      const seen = lookups.filter((h) => h === host).length - 1;
      const addrs = Array.isArray(entry[0]) ? (entry as string[][])[Math.min(seen, entry.length - 1)] : (entry as string[]);
      if (addrs.length === 0) throw new Error('ENOTFOUND');
      return addrs;
    },
    request: async (req) => {
      requests.push(req);
      return answer(req, requests.length - 1);
    },
  });
  return { f, requests, lookups };
}

const OPTS: SafeGetOptions = { maxBytes: 1000, timeoutMs: 5000 };
const failure = (r: SafeGetReply | Failure): Failure => {
  if (!('error' in r)) throw new Error('expected a failure');
  return r;
};
const code = (r: SafeGetReply | Failure) => failure(r).error.code;

afterEach(() => vi.useRealTimers());

describe('a good download', () => {
  it('returns the bytes, the type and the final address, with our own headers', async () => {
    const { f, requests } = harness(() => reply({ parts: [bytes(1, 2), bytes(3)] }));
    const r = await f.get('https://files.example.com/a.glb', {
      ...OPTS,
      headers: { Authorization: 'Token abc', Host: 'evil.test', Cookie: 'a=b', 'User-Agent': 'x', 'Accept-Encoding': 'gzip', 'X-Key': 'k' },
    });
    expect(r).toEqual({ bytes: bytes(1, 2, 3), contentType: 'model/gltf-binary', url: 'https://files.example.com/a.glb' });
    expect(requests).toHaveLength(1);
    expect(requests[0].address).toBe(PUBLIC);
    expect(requests[0].headers).toEqual({
      accept: '*/*',
      authorization: 'Token abc',
      'x-key': 'k',
      'user-agent': UA,
      'accept-encoding': 'identity',
    });
  });

  it('connects to a public address literal without asking DNS', async () => {
    const { f, requests, lookups } = harness(() => reply());
    const r = await f.get('https://8.8.8.8/a.glb', OPTS);
    expect('bytes' in r).toBe(true);
    expect(lookups).toEqual([]);
    expect(requests[0].address).toBe('8.8.8.8');
  });

  it('is built from the env user agent by the injectable class', () => {
    expect(new SafeFetchService(new FakeSourceEnv()).get).toBeTypeOf('function');
  });
});

describe('the address check', () => {
  it('refuses a name that resolves to a private address, before any request', async () => {
    const { f, requests } = harness(() => reply(), { 'files.example.com': ['10.0.0.5'] });
    const r = await f.get('https://files.example.com/a.glb', OPTS);
    expect(code(r)).toBe('bad_request');
    expect(requests).toEqual([]);
  });

  it('refuses when one of several addresses is private', async () => {
    const { f, requests } = harness(() => reply(), { 'files.example.com': [PUBLIC, '169.254.169.254'] });
    expect(code(await f.get('https://files.example.com/a.glb', OPTS))).toBe('bad_request');
    expect(requests).toEqual([]);
  });

  it('refuses a private IPv6 and a mapped one', async () => {
    const { f } = harness(() => reply(), { 'a.example.com': ['::1'], 'b.example.com': ['::ffff:7f00:1'] });
    expect(code(await f.get('https://a.example.com/x', OPTS))).toBe('bad_request');
    expect(code(await f.get('https://b.example.com/x', OPTS))).toBe('bad_request');
  });

  it('pins the checked address: a second lookup that would answer privately is never made', async () => {
    const { f, requests, lookups } = harness(() => reply(), {
      'files.example.com': [[PUBLIC], ['127.0.0.1'], ['127.0.0.1']],
    });
    const r = await f.get('https://files.example.com/a.glb', OPTS);
    expect('bytes' in r).toBe(true);
    expect(requests.map((q) => q.address)).toEqual([PUBLIC]);
    expect(lookups).toEqual(['files.example.com']);
  });

  it('says offline when the name cannot be found', async () => {
    const { f } = harness(() => reply(), { 'gone.example.com': [] });
    expect(code(await f.get('https://gone.example.com/a', OPTS))).toBe('offline');
  });

  it.each([
    'http://files.example.com/a',
    'https://127.0.0.1/a',
    'https://user:pw@files.example.com/a',
    'https://files.example.com:8443/a',
    'not a url',
  ])('refuses the link %j as bad_request', async (url) => {
    const { f, requests } = harness(() => reply());
    expect(code(await f.get(url, OPTS))).toBe('bad_request');
    expect(requests).toEqual([]);
  });
});

describe('the host list', () => {
  const hosts = ['api.example.com', '*.cdn.example.com'];

  it('refuses a host outside the list', async () => {
    const { f, requests } = harness(() => reply());
    expect(code(await f.get('https://evil.test/a', { ...OPTS, hosts }))).toBe('not_allowed');
    expect(code(await f.get('https://evilapi.example.com/a', { ...OPTS, hosts }))).toBe('not_allowed');
    expect(requests).toEqual([]);
  });

  it('allows the listed hosts', async () => {
    const { f } = harness(() => reply());
    expect('bytes' in (await f.get('https://api.example.com/a', { ...OPTS, hosts }))).toBe(true);
    expect('bytes' in (await f.get('https://x.cdn.example.com/a', { ...OPTS, hosts }))).toBe(true);
  });

  it('does not follow a redirect by default', async () => {
    const { f, requests } = harness(() => redirect('https://api.example.com/b'));
    expect(code(await f.get('https://api.example.com/a', { ...OPTS, hosts }))).toBe('not_allowed');
    expect(requests).toHaveLength(1);
  });

  it('refuses a redirect to another host outside the list, and never asks it', async () => {
    const { f, requests, lookups } = harness(() => redirect('https://evil.test/b'));
    const r = await f.get('https://api.example.com/a', { ...OPTS, hosts, maxRedirects: 2 });
    expect(code(r)).toBe('not_allowed');
    expect(requests).toHaveLength(1);
    expect(lookups).toEqual(['api.example.com']);
  });

  it('follows a redirect to a listed host but drops the caller headers on the other host', async () => {
    const { f, requests } = harness((_req, n) => (n === 0 ? redirect('https://a.cdn.example.com/f') : reply()));
    const r = await f.get('https://api.example.com/a', {
      ...OPTS,
      hosts,
      maxRedirects: 1,
      headers: { Authorization: 'Token abc' },
    });
    expect('bytes' in r).toBe(true);
    expect(requests[0].headers.authorization).toBe('Token abc');
    expect(requests[1].headers.authorization).toBeUndefined();
    expect(requests[1].headers['user-agent']).toBe(UA);
  });
});

describe('redirects without a host list', () => {
  it('follows a relative and an absolute redirect, up to three by default', async () => {
    const { f, requests } = harness((_req, n) =>
      n === 0 ? redirect('/b', 301) : n === 1 ? redirect('https://other.example.net/c', 307) : reply(),
    );
    const r = await f.get('https://files.example.com/a', OPTS);
    expect(r).toMatchObject({ url: 'https://other.example.net/c' });
    expect(requests.map((q) => q.url.href)).toEqual([
      'https://files.example.com/a',
      'https://files.example.com/b',
      'https://other.example.net/c',
    ]);
  });

  it.each([301, 302, 303, 307, 308])('follows a %s', async (status) => {
    const { f } = harness((_req, n) => (n === 0 ? redirect('/b', status) : reply()));
    expect('bytes' in (await f.get('https://files.example.com/a', OPTS))).toBe(true);
  });

  it('keeps the caller headers on the same host and drops them on another', async () => {
    const { f, requests } = harness((_req, n) =>
      n === 0 ? redirect('/b') : n === 1 ? redirect('https://other.example.net/c') : reply(),
    );
    await f.get('https://files.example.com/a', { ...OPTS, headers: { 'X-Key': 'k' } });
    expect(requests.map((q) => q.headers['x-key'])).toEqual(['k', 'k', undefined]);
  });

  it('refuses a redirect to http, to a private literal, to a port, and to a name that resolves privately', async () => {
    for (const to of ['http://files.example.com/b', 'https://127.0.0.1/b', 'https://169.254.169.254/b', 'https://files.example.com:8443/b', 'https://[::1]/b', 'https://u:p@files.example.com/b']) {
      const { f, requests } = harness(() => redirect(to));
      expect(code(await f.get('https://files.example.com/a', OPTS)), to).toBe('not_allowed');
      expect(requests).toHaveLength(1);
    }
    const { f, requests } = harness(() => redirect('https://internal.example.net/b'), {
      'internal.example.net': ['192.168.1.9'],
    });
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe('not_allowed');
    expect(requests).toHaveLength(1);
  });

  it('refuses a redirect with no location', async () => {
    const { f } = harness(() => reply({ status: 302, headers: {}, parts: [] }));
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe('not_allowed');
  });

  it('stops at the redirect cap', async () => {
    const { f, requests } = harness((_req, n) => redirect(`/hop${n + 1}`));
    const r = await f.get('https://files.example.com/a', { ...OPTS, maxRedirects: 2 });
    expect(code(r)).toBe('upstream');
    expect(requests).toHaveLength(3);
  });

  it('with the default cap of three, the fourth redirect is refused', async () => {
    const { f, requests } = harness((_req, n) => redirect(`/hop${n + 1}`));
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe('upstream');
    expect(requests).toHaveLength(4);
  });
});

describe('size cap', () => {
  it('stops reading the moment the cap is passed', async () => {
    let pulled = 0;
    async function* endless() {
      for (;;) {
        pulled++;
        yield bytes(1, 2, 3, 4);
      }
    }
    const { f } = harness(() => reply({ body: endless() }));
    const r = await f.get('https://files.example.com/a', { ...OPTS, maxBytes: 10 });
    expect(code(r)).toBe('too_big');
    expect(pulled).toBe(3);
  });

  it('accepts exactly maxBytes', async () => {
    const { f } = harness(() => reply({ parts: [bytes(1, 2), bytes(3, 4)] }));
    const r = await f.get('https://files.example.com/a', { ...OPTS, maxBytes: 4 });
    expect('bytes' in r && r.bytes.length).toBe(4);
  });

  it('refuses from content-length without reading', async () => {
    let read = false;
    async function* body() {
      read = true;
      yield bytes(1);
    }
    const { f } = harness(() =>
      reply({ headers: { 'content-type': 'model/gltf-binary', 'content-length': '5000' }, body: body() }),
    );
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe('too_big');
    expect(read).toBe(false);
  });
});

describe('timeout and cancel', () => {
  it('times out a request that never answers', async () => {
    vi.useFakeTimers();
    const { f } = harness(() => new Promise<RawReply>(() => undefined));
    const p = f.get('https://files.example.com/a', { ...OPTS, timeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(101);
    const r = failure(await p);
    expect(r.error.code).toBe('upstream');
    expect(r.error.message).toContain('took too long');
  });

  it('times out a body that stalls, and tells the transport to stop', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    async function* stalls() {
      yield bytes(1);
      await new Promise(() => undefined);
    }
    const { f } = harness((req) => {
      signal = req.signal;
      return reply({ body: stalls() });
    });
    const p = f.get('https://files.example.com/a', { ...OPTS, timeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(101);
    expect(code(await p)).toBe('upstream');
    expect(signal?.aborted).toBe(true);
  });

  it('times out a name that never resolves', async () => {
    vi.useFakeTimers();
    const f = createSafeFetch({
      userAgent: UA,
      lookup: () => new Promise<string[]>(() => undefined),
      request: async () => reply(),
    });
    const p = f.get('https://files.example.com/a', { ...OPTS, timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(51);
    expect(failure(await p).error.message).toContain('took too long');
  });

  it('stops when the caller signal aborts, also when it was already aborted', async () => {
    const ctl = new AbortController();
    const { f } = harness(() => new Promise<RawReply>(() => undefined));
    const p = f.get('https://files.example.com/a', { ...OPTS, signal: ctl.signal });
    ctl.abort();
    expect(code(await p)).toBe('upstream');
    const { f: g, requests } = harness(() => reply());
    expect(code(await g.get('https://files.example.com/a', { ...OPTS, signal: ctl.signal }))).toBe('upstream');
    expect(requests.length).toBeLessThanOrEqual(1);
  });

  it('aborts the transport signal after a normal reply (closes the socket)', async () => {
    let signal: AbortSignal | undefined;
    const { f } = harness((req) => {
      signal = req.signal;
      return reply();
    });
    await f.get('https://files.example.com/a', OPTS);
    expect(signal?.aborted).toBe(true);
  });
});

describe('content type', () => {
  it('refuses a type that is not listed, with a plain sentence', async () => {
    const { f } = harness(() => reply({ headers: { 'content-type': 'text/html; charset=utf-8' } }));
    const r = failure(await f.get('https://files.example.com/a', { ...OPTS, types: ['image/'] }));
    expect(r.error.code).toBe('not_allowed');
    expect(r.error.message).not.toContain('text/html');
  });

  it('refuses a reply with no type when types are asked', async () => {
    const { f } = harness(() => reply({ headers: {} }));
    expect(code(await f.get('https://files.example.com/a', { ...OPTS, types: ['image/'] }))).toBe('not_allowed');
  });

  it('accepts a prefix match in any case and reports the type without parameters', async () => {
    const { f } = harness(() => reply({ headers: { 'content-type': 'Image/PNG; foo=bar' } }));
    const r = await f.get('https://files.example.com/a', { ...OPTS, types: ['image/', 'application/json'] });
    expect(r).toMatchObject({ contentType: 'image/png' });
  });
});

describe('statuses and failures', () => {
  it.each([
    [401, 'not_allowed'],
    [403, 'not_allowed'],
    [404, 'no_match'],
    [429, 'rate_limited'],
    [500, 'upstream'],
    [503, 'upstream'],
    [304, 'upstream'],
    [400, 'upstream'],
  ])('maps %i to %s', async (status, expected) => {
    const { f } = harness(() => reply({ status, parts: [bytes(1)] }));
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe(expected);
  });

  it('says offline when the connection fails', async () => {
    const { f } = harness(() => {
      throw new Error('ECONNREFUSED');
    });
    expect(code(await f.get('https://files.example.com/a', OPTS))).toBe('offline');
  });

  it('never puts a header, a key or a transport message in a sentence', async () => {
    const secret = 'SECRET-abc-123';
    const headers = { Authorization: `Token ${secret}`, 'X-Api-Key': secret };
    const cases: (() => RawReply)[] = [
      () => reply({ status: 401 }),
      () => reply({ status: 403 }),
      () => reply({ status: 404 }),
      () => reply({ status: 429 }),
      () => reply({ status: 500 }),
      () => redirect('https://evil.test/x'),
      () => reply({ headers: { 'content-type': 'text/html', 'x-echo': secret } }),
      () => {
        throw new Error(`connect failed with Authorization: Token ${secret}`);
      },
    ];
    for (const answer of cases) {
      const { f } = harness(answer);
      const r = await f.get('https://api.example.com/a', { ...OPTS, headers, hosts: ['api.example.com'], types: ['image/'] });
      const text = JSON.stringify(failure(r));
      expect(text).not.toContain(secret);
      expect(text.toLowerCase()).not.toContain('authorization');
      expect(text.toLowerCase()).not.toContain('token');
    }
  });
});
