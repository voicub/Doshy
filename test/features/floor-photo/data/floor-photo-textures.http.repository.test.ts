import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/core/services/db/db-http.utils';
import { FloorPhotoTexturesHttpRepository } from '@/features/floor-photo/data/floor-photo-textures.http.repository';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('FloorPhotoTexturesHttpRepository', () => {
  const repo = new FloorPhotoTexturesHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: new URL(String(url), 'http://x'), init: init ?? {} };
  };

  it('posts the texture as a floor-photo resource with its type, name and meta', async () => {
    fetchMock.mockResolvedValue(json({ resource: { id: 'floor-a' } }, 201));
    const body = new Blob(['x']);

    await repo.put({ id: 'floor-a', mime: 'image/webp', meta: { use: 'floor-photo', size: 512 } }, body);

    const { url, init } = lastCall();
    expect(url.pathname).toBe('/api/db/resources');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      id: 'floor-a',
      kind: 'floor-photo',
      name: 'Floor photo',
      meta: JSON.stringify({ use: 'floor-photo', size: 512 }),
    });
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'image/webp' });
    expect(init.body).toBe(body);
  });

  it('rejects when the server refuses the texture', async () => {
    fetchMock.mockResolvedValue(json({ error: 'too big' }, 413));
    await expect(repo.put({ id: 'floor-a', mime: 'image/png', meta: {} }, new Blob(['x']))).rejects.toBeInstanceOf(ApiError);
  });

  it('reads a stored texture back with its type', async () => {
    fetchMock.mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }));

    const file = await repo.getFile('floor a');

    expect(lastCall().url.pathname).toBe('/api/db/resources/floor%20a');
    expect(file?.mime).toBe('image/png');
    expect(new Uint8Array(file!.buf)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('answers null for a texture the server does not have', async () => {
    fetchMock.mockResolvedValue(json({ error: 'not found' }, 404));
    expect(await repo.getFile('floor-gone')).toBeNull();
  });

  it('lists the ids of the floor textures only', async () => {
    fetchMock.mockResolvedValue(json({ resources: [{ id: 'floor-a' }, { id: 'floor-b' }], totals: {} }));

    expect(await repo.listIds()).toEqual(['floor-a', 'floor-b']);
    expect(lastCall().url.searchParams.get('kind')).toBe('floor-photo');
  });
});
