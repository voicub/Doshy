import { afterEach, describe, expect, it, vi } from 'vitest';
import { JPEG, JUNK } from '@test/features/site/domain/site-tile.fixture';
import { SiteTileGateway } from '@/features/site/data/site-tile.gateway';
import { tileProvider, tileUrl } from '@/features/site/domain/site-tiles.utils';

const P = tileProvider({});
const T = { z: 17, x: 74114, y: 45745 };

function provider(over: { status?: number; type?: string; body?: Uint8Array; headers?: Record<string, string> } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(new Uint8Array(over.body ?? JPEG), { status: over.status ?? 200, headers: { 'content-type': over.type ?? 'image/jpeg', ...over.headers } });
  });
  return calls;
}

describe('SiteTileGateway', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("downloads the provider's picture with our User-Agent, no redirects, and only the validated integers in the URL", async () => {
    const calls = provider();
    expect(await new SiteTileGateway().download(P, T)).toEqual(JPEG);
    expect(calls[0].url).toBe(tileUrl(P, T));
    expect(String(new Headers(calls[0].init?.headers).get('user-agent'))).toMatch(/doshy/i);
    expect(calls[0].init?.redirect).toBe('error');
  });

  it.each([
    ['a wrong type', { type: 'text/html', body: JUNK }],
    ['bytes that are not a picture', { body: JUNK }],
    ['an error status', { status: 503 }],
    ['an announced size above 2 MB', { headers: { 'content-length': String(3 * 1024 * 1024) } }],
  ])('answers null for %s', async (_name, over) => {
    provider(over);
    expect(await new SiteTileGateway().download(P, T)).toBeNull();
  });

  it('lets a network failure through for the use case to log', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed')));
    await expect(new SiteTileGateway().download(P, T)).rejects.toThrow('fetch failed');
  });
});
