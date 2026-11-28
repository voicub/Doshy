import { afterEach, describe, expect, it, vi } from 'vitest';
import { PolyHavenHttpRepository } from '@/features/polyhaven/data/polyhaven.http.repository';
import { PhRequestError } from '@/features/polyhaven/domain/polyhaven.errors';
import { makePhItem } from '@test/features/polyhaven/domain/polyhaven.fixture';

const putResource = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/core/services/db/db-resources.utils', () => ({ putResource }));

const stubFetch = (answer: (url: string) => Response | Promise<Response>) => {
  const fn = vi.fn(async (url: string) => answer(url));
  vi.stubGlobal('fetch', fn);
  return fn;
};
afterEach(() => {
  vi.unstubAllGlobals();
  putResource.mockClear();
});

describe('PolyHavenHttpRepository', () => {
  describe('browse', () => {
    it('asks the assets route and keeps only well formed items', async () => {
      const fetch = stubFetch(() => Response.json({ items: [makePhItem(), { id: 'bad id' }], total: 1, page: 0, limit: 48 }));
      const page = await new PolyHavenHttpRepository().browse('models', { q: 'chair', filter: 'seating', page: 0 });
      expect(page).toEqual({ items: [makePhItem()], total: 1, page: 0, limit: 48 });
      expect(fetch.mock.calls[0][0]).toBe('/api/polyhaven/assets?t=models&q=chair&page=0&f=seating');
    });

    it('refuses an answer that is not a page', async () => {
      stubFetch(() => Response.json({ items: 'no' }));
      await expect(new PolyHavenHttpRepository().browse('models', { q: '', page: 0 })).rejects.toMatchObject({ message: 'Poly Haven answered with something this app could not read.', offline: false });
    });

    it('says the server sentence, and offline when the code or the status says so', async () => {
      stubFetch(() => Response.json({ error: 'Poly Haven cannot be reached right now.', code: 'offline' }, { status: 502 }));
      const repo = new PolyHavenHttpRepository();
      await expect(repo.browse('models', { q: '', page: 0 })).rejects.toMatchObject({ message: 'Poly Haven cannot be reached right now.', offline: true });
      stubFetch(() => Response.json({ error: 'Nope' }, { status: 429 }));
      await expect(repo.browse('models', { q: '', page: 0 })).rejects.toMatchObject({ message: 'Nope', offline: false });
      stubFetch(() => new Response('<html>', { status: 503 }));
      await expect(repo.browse('models', { q: '', page: 0 })).rejects.toMatchObject({ message: 'Poly Haven did not answer.', offline: true });
    });

    it('is offline when the network fails, but an abort stays an abort', async () => {
      const repo = new PolyHavenHttpRepository();
      stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
      const err = await repo.browse('models', { q: '', page: 0 }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(PhRequestError);
      expect(err).toMatchObject({ offline: true });
      stubFetch(() => Promise.reject(new DOMException('aborted', 'AbortError')));
      await expect(repo.browse('models', { q: '', page: 0 })).rejects.toMatchObject({ name: 'AbortError' });
    });
  });

  describe('download', () => {
    it('asks the download route with the kind, id and size', async () => {
      const fetch = stubFetch(() => new Response(new Uint8Array([1, 2, 3])));
      const bytes = await new PolyHavenHttpRepository().download('hdri', 'sunset_x', '2k');
      expect(new Uint8Array(bytes)).toEqual(new Uint8Array([1, 2, 3]));
      expect(fetch.mock.calls[0][0]).toBe('/api/polyhaven/download?kind=hdri&id=sunset_x&res=2k');
    });

    it('refuses an id that is not an asset id before asking', async () => {
      const fetch = stubFetch(() => new Response(''));
      await expect(new PolyHavenHttpRepository().download('model', '../x')).rejects.toMatchObject({ message: 'That is not a Poly Haven asset.', offline: false });
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('keepAsResource', () => {
    it('stores the file under an id made of its hash and returns it', async () => {
      const bytes = new Uint8Array([1, 2, 3]).buffer;
      const id = await new PolyHavenHttpRepository().keepAsResource('material', { id: 'rock_1', name: 'Rock', authors: ['Jo'] }, bytes);
      expect(id).toMatch(/^mat-[0-9a-f]{24}$/);
      expect(putResource).toHaveBeenCalledWith({ id, kind: 'material', mime: 'application/octet-stream', name: 'Rock', meta: { asset: 'rock_1', name: 'Rock', authors: ['Jo'] } }, bytes);
    });
  });
});
