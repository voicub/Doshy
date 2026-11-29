import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { GuestApiHttpRepository } from '@/features/guests/data/guest-api.http.repository';
import { ModelServerHttpRepository } from '@/features/models/data/model-server.http.repository';
import { makeStoredModel } from '@test/features/models/domain/stored-model.fixture';
import { FakeGuestApiClient } from '@test/features/guests/domain/guest-api.http.repository.fake';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const GUEST_TOKEN = 'abcdefghijklmnopqrstuv'; // 22 characters, like a real link's

describe('ModelServerHttpRepository', () => {
  const repo = new ModelServerHttpRepository(new GuestApiHttpRepository());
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

  it('posts the file as a model resource with its type, name and size', async () => {
    fetchMock.mockResolvedValue(json({ resource: { id: 'm_1' } }, 201));
    const m = makeStoredModel({ ext: 'gltf' });

    await repo.put('m_1', m, 'Sofa');

    const { url, init } = lastCall();
    expect(url.pathname).toBe('/api/db/resources');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      id: 'm_1',
      kind: 'model',
      name: 'Sofa',
      meta: JSON.stringify({ ext: 'gltf', bytes: 3 }),
    });
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'model/gltf+json' });
    expect(init.body).toBe(m.buf);
  });

  it('names the resource after its id when no name is given', async () => {
    fetchMock.mockResolvedValue(json({ resource: {} }, 201));

    await repo.put('m_1', makeStoredModel());

    expect(lastCall().url.searchParams.get('name')).toBe('m_1');
    expect(lastCall().init.headers).toEqual({ 'content-type': 'model/gltf-binary' });
  });

  it('lets the refusal of the server through with its words', async () => {
    fetchMock.mockResolvedValue(json({ error: 'too big', code: 'too_big' }, 413));
    await expect(repo.put('m_1', makeStoredModel())).rejects.toMatchObject({ status: 413, message: 'too big' });
    await expect(repo.put('m_1', makeStoredModel())).rejects.toBeInstanceOf(ApiError);
  });

  it('reports an unreachable server as a NetError', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed to fetch'));
    await expect(repo.put('m_1', makeStoredModel())).rejects.toBeInstanceOf(NetError);
  });

  it('reads a file with the type it was stored as, glb unless it is gltf', async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'model/gltf+json' } }));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'model/gltf-binary' } }));

    const gltf = await repo.get('m_1');
    const glb = await repo.get('m_2');

    expect(lastCall().url.pathname).toBe('/api/db/resources/m_2');
    expect([gltf?.ext, glb?.ext]).toEqual(['gltf', 'glb']);
    expect(glb?.buf.byteLength).toBe(2);
  });

  it('is undefined for a model the server does not have', async () => {
    fetchMock.mockResolvedValue(json({ error: 'gone', code: 'not_found' }, 404));
    expect(await repo.get('nope')).toBeUndefined();
  });

  it('counts deleting what is already gone as done', async () => {
    fetchMock.mockResolvedValue(json({ error: 'gone', code: 'not_found' }, 404));
    await expect(repo.remove('nope')).resolves.toBeUndefined();
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('lists the ids of the model resources', async () => {
    fetchMock.mockResolvedValue(json({ resources: [{ id: 'a' }, { id: 'b' }], totals: {} }));

    expect(await repo.listIds()).toEqual(['a', 'b']);
    expect(lastCall().url.search).toBe('?kind=model');
  });

  describe('on a shared link', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('knows which page it is on', () => {
      vi.stubGlobal('location', { pathname: `/view/${GUEST_TOKEN}` });
      expect(repo.onGuestPage()).toBe(true);
      vi.stubGlobal('location', { pathname: '/' });
      expect(repo.onGuestPage()).toBe(false);
    });

    it("reads a model from the link's own route", async () => {
      vi.stubGlobal('location', { pathname: `/view/${GUEST_TOKEN}` });
      fetchMock.mockResolvedValue(new Response(new Uint8Array([9]), { headers: { 'content-type': 'model/gltf+json' } }));

      const m = await repo.getAsGuest('m_1');

      expect(lastCall().url.pathname).toBe(`/api/guest/${GUEST_TOKEN}/resource/m_1`);
      expect(m?.ext).toBe('gltf');
    });

    it('is undefined when the address holds no link token', async () => {
      vi.stubGlobal('location', { pathname: '/view/' });
      expect(await repo.getAsGuest('m_1')).toBeUndefined();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('asks the guest client for the model with the token of the address', async () => {
      vi.stubGlobal('location', { pathname: `/view/${GUEST_TOKEN}` });
      const guests = new FakeGuestApiClient();
      guests.models.set('m_1', { ext: 'gltf', buf: new ArrayBuffer(1) });
      expect(await new ModelServerHttpRepository(guests).getAsGuest('m_1')).toEqual({ ext: 'gltf', buf: new ArrayBuffer(1) });
      expect(guests.callsTo('fetchModel')[0].args).toEqual([GUEST_TOKEN, 'm_1']);
    });
  });
});
