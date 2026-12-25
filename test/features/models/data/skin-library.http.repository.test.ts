import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '@/core/utils/sha256.utils';
import { SkinLibraryHttpRepository } from '@/features/models/data/skin-library.http.repository';
import { SKIN_IMAGE } from '@/features/models/domain/model-skin.utils';
import {
  SKIN_TOO_BIG_MESSAGE,
  SKIN_UNREADABLE_MESSAGE,
  SKIN_WRONG_TYPE_MESSAGE,
} from '@/features/models/domain/skin-upload.utils';
import { packMaterial } from '@/features/polyhaven/domain/polyhaven-material.utils';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const jpegFile = (name = 'oak.jpg') => new File([new Uint8Array(JPEG_HEAD)], name, { type: 'image/jpeg' });

const row = (id: string, kind: string, name: string, meta: unknown = null) => ({
  id,
  kind,
  name,
  mime: 'x',
  size: 1,
  hash: `h-${id}`,
  meta,
  createdAt: 5,
});

describe('SkinLibraryHttpRepository', () => {
  const repo = new SkinLibraryHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const urls = () => fetchMock.mock.calls.map(([u]) => new URL(String(u), 'http://x'));
  const lastPost = () => {
    const call = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').at(-1);
    return { url: new URL(String(call?.[0]), 'http://x'), init: call?.[1] ?? {} };
  };

  describe('list', () => {
    it('lists materials, floor photos and only the uploads that say use "skin"', async () => {
      fetchMock.mockImplementation(async (input) => {
        const kind = new URL(String(input), 'http://x').searchParams.get('kind');
        const resources =
          kind === 'material'
            ? [row('mat-a', 'material', 'Leather')]
            : kind === 'floor-photo'
              ? [row('floor-a', 'floor-photo', 'Floor photo')]
              : [
                  row('skin-a', 'image', 'Oak', { use: 'skin' }),
                  row('trace-a', 'image', 'Plan', { use: 'trace' }),
                  row('plain', 'image', 'No meta'),
                ];
        return json({ resources, totals: {} });
      });

      const list = await repo.list();

      expect(list.map((r) => [r.kind, r.id])).toEqual([
        ['material', 'mat-a'],
        ['floor-photo', 'floor-a'],
        ['image', 'skin-a'],
      ]);
      expect(urls().map((u) => u.searchParams.get('kind')).sort()).toEqual(['floor-photo', 'image', 'material']);
      expect(list[2].url).toBe('/api/db/resources/skin-a?h=h-skin-a');
    });

    it('rejects when the server cannot be reached, for the caller to say so', async () => {
      fetchMock.mockRejectedValue(new TypeError('offline'));
      await expect(repo.list()).rejects.toBeDefined();
    });
  });

  describe('materialPreview', () => {
    it('reads the name, real size and colour picture from the file header', async () => {
      const colour = new Uint8Array([...JPEG_HEAD, 1, 2, 3]);
      const file = packMaterial({ asset: 'leather_01', name: 'Leather 01', authors: ['A'], scaleM: 0.4 }, { diff: colour }, 1e6);
      fetchMock.mockResolvedValue(new Response(file.slice(), { headers: { 'content-type': 'application/octet-stream' } }));

      const p = await repo.materialPreview('mat-a');

      expect(urls().at(-1)?.pathname).toBe('/api/db/resources/mat-a');
      expect(p?.name).toBe('Leather 01');
      expect(p?.scaleM).toBe(0.4);
      expect(p?.colour.type).toBe('image/jpeg');
      expect(new Uint8Array(await p!.colour.arrayBuffer())).toEqual(colour);
    });

    it('answers null for a file the server does not have, a bad file or a failed request', async () => {
      fetchMock.mockResolvedValueOnce(json({ error: 'not found' }, 404));
      expect(await repo.materialPreview('mat-gone')).toBeNull();
      fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])));
      expect(await repo.materialPreview('mat-bad')).toBeNull();
      fetchMock.mockRejectedValueOnce(new TypeError('offline'));
      expect(await repo.materialPreview('mat-off')).toBeNull();
    });
  });

  describe('upload', () => {
    type Canvas = { width: number; height: number; getContext: () => object | null; toBlob: (cb: (b: Blob | null) => void, type: string) => void };
    const canvases: Canvas[] = [];
    const drawn: string[] = [];
    let encodes: Record<string, string | null>; // type asked -> type the browser answers with (null = no blob)

    beforeEach(() => {
      canvases.length = 0;
      drawn.length = 0;
      encodes = { 'image/webp': 'image/webp' };
      const ctx = {
        imageSmoothingQuality: '',
        globalCompositeOperation: '',
        fillStyle: '',
        drawImage: () => drawn.push('draw'),
        fillRect: () => drawn.push('fill'),
      };
      vi.stubGlobal('document', {
        createElement: () => {
          const c: Canvas = {
            width: 0,
            height: 0,
            getContext: () => ctx,
            toBlob: (cb, type) => {
              const answer = encodes[type];
              cb(answer ? new Blob([`${type}:${c.width}x${c.height}`], { type: answer }) : null);
            },
          };
          canvases.push(c);
          return c;
        },
      });
      vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4096, height: 1024, close: vi.fn() })));
      fetchMock.mockImplementation(async () => json({ resource: { id: 'x', deduped: false } }, 201));
    });

    it('redraws at most 2048 px, stores WebP as an image resource with meta use "skin" and an id from the hash', async () => {
      const r = await repo.upload(jpegFile('Oak Veneer.JPG'));

      const bytes = new TextEncoder().encode('image/webp:2048x512');
      const id = `skin-${sha256Hex(bytes).slice(0, 24)}`;
      expect(r).toEqual({ ok: true, id, name: 'Oak Veneer' });
      expect(canvases[0]).toMatchObject({ width: 0, height: 0 }); // freed after use
      const { url, init } = lastPost();
      expect(url.pathname).toBe('/api/db/resources');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        id,
        kind: 'image',
        name: 'Oak Veneer',
        meta: JSON.stringify(SKIN_IMAGE.meta),
      });
      expect(init.headers).toEqual({ 'content-type': 'image/webp' });
      expect(SKIN_IMAGE.idRe.test(id)).toBe(true);
    });

    it('stores the same picture under the same id twice, so the server keeps one', async () => {
      const a = await repo.upload(jpegFile());
      const b = await repo.upload(jpegFile('copy.jpg'));
      expect(a.ok && b.ok && a.id === b.id).toBe(true);
    });

    it('falls back to JPEG, on white, when the browser cannot encode WebP', async () => {
      encodes = { 'image/webp': 'image/png', 'image/jpeg': 'image/jpeg' };

      const r = await repo.upload(jpegFile());

      expect(r.ok).toBe(true);
      expect(drawn).toEqual(['draw', 'fill']);
      expect(lastPost().init.headers).toEqual({ 'content-type': 'image/jpeg' });
    });

    it('says the picture is unreadable when the browser cannot open or encode it, and stores nothing', async () => {
      vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('decode'))));
      expect(await repo.upload(jpegFile())).toEqual({ ok: false, message: SKIN_UNREADABLE_MESSAGE });

      vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 10, height: 10, close: vi.fn() })));
      encodes = {};
      expect(await repo.upload(jpegFile())).toEqual({ ok: false, message: SKIN_UNREADABLE_MESSAGE });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refuses a wrong type or an over 12 MB file by its bytes and stores nothing', async () => {
      const gif = new File([new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])], 'a.jpg', { type: 'image/jpeg' });
      expect(await repo.upload(gif)).toEqual({ ok: false, message: SKIN_WRONG_TYPE_MESSAGE });

      const big = new File([new Uint8Array(SKIN_IMAGE.maxSourceBytes + 1)], 'big.jpg', { type: 'image/jpeg' });
      expect(await repo.upload(big)).toEqual({ ok: false, message: SKIN_TOO_BIG_MESSAGE });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('reports a server refusal in words and does not throw', async () => {
      fetchMock.mockResolvedValue(json({ error: 'No space left.' }, 507));
      const r = await repo.upload(jpegFile());
      expect(r.ok).toBe(false);
      expect(!r.ok && r.message).toContain('Your model is unchanged.');
    });

    it('reports an unreachable server in words', async () => {
      fetchMock.mockRejectedValue(new TypeError('offline'));
      const r = await repo.upload(jpegFile());
      expect(!r.ok && r.message).toMatch(/cannot be reached/);
    });
  });
});
