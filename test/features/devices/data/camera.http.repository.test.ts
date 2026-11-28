import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { CameraHttpRepository } from '@/features/devices/data/camera.http.repository';

const realFetch = globalThis.fetch;
let seen: { url: string; headers: Headers }[];

function answer(res: () => Response) {
  seen = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(url), headers: new Headers(init?.headers) });
    return res();
  }) as typeof fetch;
}
const still = (etag: string | null = null) =>
  new CameraHttpRepository().still('camera.front door', etag, new AbortController().signal);

beforeEach(() => {
  bindHomeScope(new FakeHomeScope(null));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('CameraHttpRepository.still', () => {
  it('turns a 200 into an image with its blob and ETag', async () => {
    answer(() => new Response('jpeg-bytes', { headers: { ETag: '"e1"' } }));
    const r = await still();
    expect(r.kind).toBe('image');
    if (r.kind !== 'image') return;
    expect(await r.blob.text()).toBe('jpeg-bytes');
    expect(r.etag).toBe('"e1"');
  });

  it('turns a 200 without an ETag into an image with a null ETag', async () => {
    answer(() => new Response('x'));
    expect(await still()).toMatchObject({ kind: 'image', etag: null });
  });

  it('maps 304 to unchanged, 429 to busy and anything else to failed', async () => {
    answer(() => new Response(null, { status: 304 }));
    expect(await still('"e1"')).toEqual({ kind: 'unchanged' });
    answer(() => new Response('', { status: 429 }));
    expect(await still()).toEqual({ kind: 'busy' });
    for (const status of [404, 500, 502]) {
      answer(() => new Response('', { status }));
      expect(await still()).toEqual({ kind: 'failed' });
    }
  });

  it('asks the encoded camera URL and sends If-None-Match only when it has an ETag', async () => {
    answer(() => new Response('x'));
    await still('"e1"');
    await still(null);
    expect(seen[0].url).toBe('/api/ha/camera?entity=camera.front%20door');
    expect(seen[0].headers.get('if-none-match')).toBe('"e1"');
    expect(seen[1].headers.get('if-none-match')).toBeNull();
  });
});
