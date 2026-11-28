import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteCityHttpRepository } from '@/features/site/data/site-city.http.repository';
import type { CityWant } from '@/features/site/domain/site-city-state.utils';

const OBJ = 'o house\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
const META = { z: 16, x: 34000, y: 22000, nx: 3, ny: 3, terrain: true, roads: true };
const URL_WANT: CityWant = { key: 'vectiler:q', from: 'vectiler', url: '/api/site/city?lat=48.1&lon=11.5&tiles=3&terrain=1&roads=1' };
const FILE_WANT: CityWant = { key: 'file:city-a', from: 'file', file: { id: 'city-a', name: 'a.obj', z: 15, x: 5, y: 6 } };

describe('SiteCityHttpRepository', () => {
  const fetchMock = vi.fn();
  const signal = new AbortController().signal;
  const repo = () => new SiteCityHttpRepository();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('load a Vectiler run', () => {
    const reply = (meta: unknown = META) => new Response(OBJ, { headers: { 'x-city-meta': JSON.stringify(meta) } });

    it('fetches the route, reads the placement from the meta header and parses the OBJ', async () => {
      fetchMock.mockResolvedValue(reply());
      const out = await repo().load(URL_WANT, false, signal);
      expect(fetchMock.mock.calls[0][0]).toBe(URL_WANT.from === 'vectiler' ? URL_WANT.url : '');
      expect(out).toMatchObject({ z: 16, origin: { x: 34000, y: 22000 }, terrain: true, from: 'vectiler' });
      expect(out.obj.tris).toHaveLength(3);
    });

    it('skips the server cache when asked to', async () => {
      fetchMock.mockResolvedValue(reply());
      await repo().load(URL_WANT, true, signal);
      expect(String(fetchMock.mock.calls[0][0])).toMatch(/&fresh=1$/);
    });

    it("fails with the server's sentence, or a plain one when there is none", async () => {
      fetchMock.mockResolvedValueOnce(Response.json({ error: 'Vectiler is not installed.' }, { status: 503 }));
      await expect(repo().load(URL_WANT, false, signal)).rejects.toThrow('Vectiler is not installed.');
      fetchMock.mockResolvedValueOnce(new Response('x', { status: 500 }));
      await expect(repo().load(URL_WANT, false, signal)).rejects.toThrow('The city model could not be loaded.');
    });

    it('refuses an answer whose placement header is missing or wrong', async () => {
      const sentence = 'The city model came back in a form this version does not understand.';
      fetchMock.mockResolvedValueOnce(new Response(OBJ));
      await expect(repo().load(URL_WANT, false, signal)).rejects.toThrow(sentence);
      fetchMock.mockResolvedValueOnce(reply({ z: 'x' }));
      await expect(repo().load(URL_WANT, false, signal)).rejects.toThrow(sentence);
    });
  });

  describe('load an imported file', () => {
    it('reads the resource, unpacks it and puts the model at the saved tile', async () => {
      const { gzipSync } = await import('node:zlib');
      fetchMock.mockResolvedValue(new Response(gzipSync(OBJ), { headers: { 'content-type': 'application/octet-stream' } }));
      const out = await repo().load(FILE_WANT, false, signal);
      expect(String(fetchMock.mock.calls[0][0])).toBe('/api/db/resources/city-a');
      expect(out).toMatchObject({ z: 15, origin: { x: 5, y: 6 }, terrain: true, from: 'file' });
    });

    it('centres the model on the site when no tile was saved', async () => {
      fetchMock.mockResolvedValue(new Response(OBJ));
      const out = await repo().load({ key: 'file:b', from: 'file', file: { id: 'b', name: 'b.obj', z: 16 } }, false, signal);
      expect(out.origin).toBeUndefined();
    });

    it('says the file is gone when the server no longer has it', async () => {
      fetchMock.mockResolvedValue(Response.json({ error: 'not found' }, { status: 404 }));
      await expect(repo().load(FILE_WANT, false, signal)).rejects.toThrow(/not on this server any more/);
    });

    it("explains a server that cannot be reached with the transport's own sentence", async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
      await expect(repo().load(FILE_WANT, false, signal)).rejects.toThrow('The server cannot be reached.');
    });
  });

  describe('importFile', () => {
    const stored = () => Response.json({ resource: { id: 'x', deduped: false } });

    it('checks, packs and stores the file as a resource of kind city, and returns it', async () => {
      fetchMock.mockImplementation(async () => stored());
      const file = new File([OBJ], 'town.obj');
      const out = await repo().importFile(file, { z: 16, x: 34000, y: 22000 });
      expect(out).toMatchObject({ name: 'town.obj', z: 16, x: 34000, y: 22000 });
      expect(out.id).toMatch(/^city-[a-z0-9]+-[a-z0-9]+$/);
      const [url, init] = fetchMock.mock.calls[0];
      const query = new URL(String(url), 'http://x').searchParams;
      expect(query.get('kind')).toBe('city');
      expect(query.get('id')).toBe(out.id);
      expect(JSON.parse(query.get('meta') ?? '')).toEqual({ z: 16, x: 34000, y: 22000, bytes: OBJ.length });
      expect(init.method).toBe('POST');
      expect(gunzipSync(init.body).toString()).toBe(OBJ);
    });

    it('stores a model without tile numbers as just its zoom', async () => {
      fetchMock.mockImplementation(async () => stored());
      const out = await repo().importFile(new File([OBJ], ''), { z: 15 });
      expect(out).toMatchObject({ name: 'city model.obj', z: 15 });
      expect('x' in out).toBe(false);
    });

    it('refuses bad tile numbers, a file that is too large and one that is not an OBJ, before sending anything', async () => {
      await expect(repo().importFile(new File([OBJ], 'a.obj'), { z: 3 })).rejects.toThrow(/zoom is a whole number from 10 to 18/);
      await expect(repo().importFile(new File([OBJ], 'a.obj'), { z: 16, x: 1 })).rejects.toThrow('Give both tile numbers, or leave both empty.');
      const huge = new File([OBJ], 'big.obj');
      Object.defineProperty(huge, 'size', { value: 201 * 1024 * 1024 });
      await expect(repo().importFile(huge, { z: 16 })).rejects.toThrow('That file is too large to draw (over 200 MB). Make the model from fewer tiles.');
      await expect(repo().importFile(new File(['hello'], 'a.obj'), { z: 16 })).rejects.toThrow('There is no building or road in that city model.');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("shows the server's sentence when it refuses the file, and a plain one otherwise", async () => {
      fetchMock.mockResolvedValueOnce(Response.json({ error: 'No room left on this server.' }, { status: 413 }));
      await expect(repo().importFile(new File([OBJ], 'a.obj'), { z: 16 })).rejects.toThrow('No room left on this server.');
      fetchMock.mockResolvedValueOnce(Response.json({ resource: 'nonsense' }));
      await expect(repo().importFile(new File([OBJ], 'a.obj'), { z: 16 })).resolves.toMatchObject({ z: 16 });
    });
  });
});
