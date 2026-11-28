import { afterEach, describe, expect, it, vi } from 'vitest';
import { terrariumPng } from '@test/features/site/domain/site-terrain.fixture';
import { SiteTerrainTileGateway } from '@/features/site/data/site-terrain-tile.gateway';
import { decodeTerrarium } from '@/features/site/domain/png-terrarium.utils';
import { terrainTileUrl } from '@/features/site/domain/site-terrain-tiles.utils';

const T = { z: 14, x: 8191, y: 5448 };
const png = terrariumPng((x) => 100 + x / 16);

function aws(over: { status?: number; type?: string; body?: Uint8Array; headers?: Record<string, string> } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(new Uint8Array(over.body ?? png), { status: over.status ?? 200, headers: { 'content-type': over.type ?? 'image/png', ...over.headers } });
  });
  return calls;
}

describe('SiteTerrainTileGateway', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('downloads one tile from the dataset with our User-Agent and no redirects', async () => {
    const calls = aws();
    const bytes = await new SiteTerrainTileGateway().download(T);
    expect(bytes && decodeTerrarium(bytes)).toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(terrainTileUrl(T));
    expect(String(new Headers(calls[0].init?.headers).get('user-agent'))).toMatch(/doshy/i);
    expect(calls[0].init?.redirect).toBe('error');
  });

  it.each([
    ['a wrong type', { type: 'text/html', body: new TextEncoder().encode('<html>slow down</html>') }],
    ['a damaged picture', { body: new TextEncoder().encode('not a png at all, 500 bytes of junk'.repeat(20)) }],
    ['an error status', { status: 429 }],
    ['an announced size above the cap', { headers: { 'content-length': String(10 * 1024 * 1024) } }],
  ])('answers null for %s', async (_name, over) => {
    aws(over);
    expect(await new SiteTerrainTileGateway().download(T)).toBeNull();
  });

  it('lets a network failure through for the use case to log', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed')));
    await expect(new SiteTerrainTileGateway().download(T)).rejects.toThrow('fetch failed');
  });
});
