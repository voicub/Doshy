import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SitePhotoHttpRepository } from '@/features/site/data/site-photo.http.repository';
import { TILE_PX, planTiles } from '@/features/site/domain/site-photo-math.utils';
import { SITE_TILE_MAX_ZOOM } from '@/features/site/domain/site.model';

const CENTER = { lat: 48.1, lon: 11.5 };
const RADIUS = 100;

type FakeContext = { fillStyle: string; fillRect: Mock; drawImage: Mock; getImageData: Mock };
type FakeCanvas = { width: number; height: number; getContext: Mock };
const makeCanvas = (ctx: FakeContext | null = null): FakeCanvas => ({
  width: 0,
  height: 0,
  getContext: vi.fn(() => ctx),
});
const makeContext = (): FakeContext => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn(), getImageData: vi.fn() });

describe('SitePhotoHttpRepository', () => {
  const fetchMock = vi.fn();
  const signal = new AbortController().signal;
  let ctx: FakeContext;
  let canvas: FakeCanvas;
  const close = vi.fn();
  const tile = (credit = 'Imagery: Test provider') => new Response('jpeg', { headers: { 'x-tile-credit': credit } });

  beforeEach(() => {
    fetchMock.mockReset();
    close.mockReset();
    ctx = makeContext();
    canvas = makeCanvas(ctx);
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close })));
    vi.stubGlobal('document', { createElement: vi.fn(() => canvas) });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('load', () => {
    it('fetches every covering tile from the tile route and stitches them on one canvas', async () => {
      const plan = planTiles(CENTER, RADIUS, SITE_TILE_MAX_ZOOM);
      fetchMock.mockImplementation(async () => tile());
      const photo = await new SitePhotoHttpRepository().load(CENTER, RADIUS, signal);
      const urls = fetchMock.mock.calls.map((c) => String(c[0])).sort();
      expect(urls).toHaveLength(plan.cols * plan.rows);
      expect(urls[0]).toMatch(new RegExp(`^/api/site/tile/${plan.z}/\\d+/\\d+$`));
      expect(photo).toMatchObject({ zoom: plan.z, failed: 0, credit: 'Imagery: Test provider', bounds: plan.bounds, metresPerPixel: plan.metresPerPixel });
      expect([canvas.width, canvas.height]).toEqual([plan.cols * TILE_PX, plan.rows * TILE_PX]);
      expect(ctx.drawImage).toHaveBeenCalledTimes(plan.cols * plan.rows);
      expect(close).toHaveBeenCalledTimes(plan.cols * plan.rows);
    });

    it('paints a tile that could not be loaded as plain grass and counts it', async () => {
      let n = 0;
      fetchMock.mockImplementation(async () => (n++ === 0 ? new Response('x', { status: 500 }) : tile()));
      const plan = planTiles(CENTER, RADIUS, SITE_TILE_MAX_ZOOM);
      const photo = await new SitePhotoHttpRepository().load(CENTER, RADIUS, signal);
      expect(photo.failed).toBe(1);
      expect(ctx.drawImage).toHaveBeenCalledTimes(plan.cols * plan.rows - 1);
      expect(ctx.fillStyle).toBe('#5f7a45');
      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, canvas.width, canvas.height);
    });

    it('fails with a plain sentence when no tile at all could be loaded', async () => {
      fetchMock.mockImplementation(async () => new Response('x', { status: 502 }));
      await expect(new SitePhotoHttpRepository().load(CENTER, RADIUS, signal)).rejects.toThrow(
        'The satellite pictures could not be loaded. Check the connection and try again.',
      );
    });

    it('fails with a plain sentence when the browser cannot draw', async () => {
      canvas.getContext.mockReturnValue(null);
      fetchMock.mockImplementation(async () => tile());
      await expect(new SitePhotoHttpRepository().load(CENTER, RADIUS, signal)).rejects.toThrow('This browser cannot draw the satellite picture.');
    });

    it('asks once more one zoom level up when the server says its tiles are not that deep', async () => {
      fetchMock.mockImplementation(async (url: string) =>
        url.includes(`/${SITE_TILE_MAX_ZOOM}/`) ? new Response('x', { status: 404, headers: { 'x-tile-max-zoom': '15' } }) : tile(),
      );
      const photo = await new SitePhotoHttpRepository().load(CENTER, RADIUS, signal);
      expect(photo.zoom).toBe(15);
      expect(photo.failed).toBe(0);
    });

    it('rejects when the caller aborts, instead of painting a half finished picture', async () => {
      const ctrl = new AbortController();
      ctrl.abort();
      fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
        init.signal?.throwIfAborted();
        return tile();
      });
      await expect(new SitePhotoHttpRepository().load(CENTER, RADIUS, ctrl.signal)).rejects.toBeDefined();
      expect(ctx.drawImage).not.toHaveBeenCalled();
    });
  });

  describe('detectTrees', () => {
    const photo = () => ({
      canvas: canvas as unknown as HTMLCanvasElement,
      bounds: { x0: -50, y0: -50, x1: 50, y1: 50 },
      zoom: 17,
      metresPerPixel: 1,
      failed: 0,
      credit: '',
    });

    it('finds nothing when the canvas has no 2d context', async () => {
      canvas.getContext.mockReturnValue(null);
      expect(await new SitePhotoHttpRepository().detectTrees(photo())).toEqual([]);
    });

    it('finds nothing in a picture with no green', async () => {
      const width = 64;
      canvas.width = canvas.height = width;
      ctx.getImageData.mockReturnValue({ width, height: width, data: new Uint8ClampedArray(width * width * 4).fill(128) });
      expect(await new SitePhotoHttpRepository().detectTrees(photo())).toEqual([]);
      expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, width, width);
    });
  });
});
