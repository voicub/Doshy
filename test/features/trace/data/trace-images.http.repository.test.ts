import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { TraceImagesHttpRepository } from '@/features/trace/data/trace-images.http.repository';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('TraceImagesHttpRepository', () => {
  const repo = new TraceImagesHttpRepository();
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

  it('posts the picture as an image resource with its type, name and size', async () => {
    fetchMock.mockResolvedValue(json({ resource: { id: 'trace-1' } }, 201));
    const body = new Blob([new Uint8Array([1, 2])], { type: 'image/png' });

    await repo.putImage('trace-1', 'image/png', 'Plan', { use: 'trace', w: 800, h: 600 }, body);

    const { url, init } = lastCall();
    expect(url.pathname).toBe('/api/db/resources');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      id: 'trace-1',
      kind: 'image',
      name: 'Plan',
      meta: JSON.stringify({ use: 'trace', w: 800, h: 600 }),
    });
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'image/png' });
    expect(init.body).toBe(body);
  });

  it('turns a refusal into the ApiError and an outage into the NetError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'Too big.', code: 'too_big' }, 413));
    await expect(
      repo.putImage('t', 'image/png', 'n', { use: 'trace', w: 1, h: 1 }, new Blob([])),
    ).rejects.toBeInstanceOf(ApiError);
    fetchMock.mockResolvedValueOnce(json({ error: 'down' }, 503));
    await expect(
      repo.putImage('t', 'image/png', 'n', { use: 'trace', w: 1, h: 1 }, new Blob([])),
    ).rejects.toBeInstanceOf(NetError);
  });

  it('reads the picture with its stored type', async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array([7, 8, 9]), { headers: { 'content-type': 'image/jpeg' } }),
    );

    const file = await repo.getFile('trace 1');

    expect(lastCall().url.pathname).toBe('/api/db/resources/trace%201');
    expect(file?.mime).toBe('image/jpeg');
    expect([...new Uint8Array(file?.buf ?? new ArrayBuffer(0))]).toEqual([7, 8, 9]);
  });

  it('answers null when the server does not have the picture', async () => {
    fetchMock.mockResolvedValue(json({ error: 'No such file.', code: 'not_found' }, 404));
    expect(await repo.getFile('gone')).toBeNull();
  });

  it('knows a picture by the list of images', async () => {
    const row = (id: string) => ({ id, kind: 'image', name: id, mime: 'image/png', size: 1 });
    fetchMock.mockImplementation(async () =>
      json({ resources: [row('a'), row('trace-1')], totals: { count: 2, bytes: 2, limit: 9 } }),
    );

    expect(await repo.hasImage('trace-1')).toBe(true);
    expect(lastCall().url.searchParams.get('kind')).toBe('image');
    expect(await repo.hasImage('other')).toBe(false);
  });
});
