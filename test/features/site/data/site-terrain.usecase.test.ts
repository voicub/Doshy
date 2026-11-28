import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeSiteTerrainTileCache } from '@test/features/site/domain/site-terrain-tile.repository.fake';
import { FakeSiteTerrainTileGateway } from '@test/features/site/domain/site-terrain-tile.gateway.fake';
import { terrariumPng } from '@test/features/site/domain/site-terrain.fixture';
import { SiteTerrainUseCase } from '@/features/site/data/site-terrain.usecase';
import { EXTERNAL_OFF_MESSAGE } from '@/core/utils/external-data.utils';
import { TILE_PX } from '@/features/site/domain/png-terrarium.utils';
import { TERRAIN_ATTRIBUTION, TERRAIN_TTL_MS, worldPixel } from '@/features/site/domain/site-terrain-tiles.utils';
import type { TerrainAnswer } from '@/features/site/domain/site-external.utils';
import type { SiteAnswer } from '@/features/site/domain/site-answer.model';

const GREENWICH = 'lat=51.4779&lon=-0.0015&radius=250&n=65';
const START = Date.parse('2026-06-01T12:00:00Z');
const DAY = 24 * 3600_000;
const params = (s: string) => new URLSearchParams(s);
/** A gentle slope (1 m per 16 pixels eastwards, relative to the tile's own west edge so tiles meet). */
const png = new Uint8Array(terrariumPng((x) => 100 + x / 16));
const value = (a: SiteAnswer<TerrainAnswer>) => {
  if (!a.ok) throw new Error(`not ok: ${a.status} ${a.error}`);
  return a.value;
};

function setup(download: Uint8Array | null = png) {
  const cache = new FakeSiteTerrainTileCache();
  const gateway = new FakeSiteTerrainTileGateway(download);
  const logger = new FakeLoggerService();
  return { cache, gateway, logger, useCase: new SiteTerrainUseCase(cache, gateway, logger) };
}

describe('SiteTerrainUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => vi.useRealTimers());

  it('the ground of a site: the tiles it needs, a grid with 0 at the centre, the credit', async () => {
    const { cache, gateway, useCase } = setup();
    const [wx, wy] = worldPixel(51.4779, -0.0015, 14);
    const answer = value(await useCase.load(params(GREENWICH)));
    expect(answer.zoom).toBe(14);
    expect(answer.tiles).toBeGreaterThanOrEqual(1);
    expect(answer.tiles).toBeLessThanOrEqual(4);
    expect(answer.terrain.n).toBe(65);
    expect(answer.terrain.h[32 * 65 + 32]).toBe(0);
    expect(answer.terrain.src).toBe('aws');
    expect(answer.attribution).toBe(TERRAIN_ATTRIBUTION);
    const asked = gateway.callsTo('download').map((c) => c.args[0]);
    expect(asked).toContainEqual({ z: 14, x: Math.floor(wx / TILE_PX), y: Math.floor(wy / TILE_PX) });
    expect(cache.callsTo('write')).toHaveLength(asked.length);
  });

  it('a second load costs nothing: the tiles are kept in memory', async () => {
    const { gateway, cache, useCase } = setup();
    await useCase.load(params(GREENWICH));
    const downloads = gateway.callsTo('download').length;
    const reads = cache.callsTo('read').length;
    await useCase.load(params(GREENWICH));
    expect(gateway.callsTo('download')).toHaveLength(downloads);
    expect(cache.callsTo('read')).toHaveLength(reads);
  });

  it('a restart (nothing in memory) still finds the tile on disk when it is younger than the TTL', async () => {
    const { gateway, cache, useCase } = setup();
    const first = new SiteTerrainUseCase(cache, gateway, new FakeLoggerService());
    await first.load(params(GREENWICH));
    const downloads = gateway.callsTo('download').length;
    await useCase.load(params(GREENWICH));
    expect(gateway.callsTo('download')).toHaveLength(downloads);
  });

  it('an old tile is fetched again and rewritten, and kept when the dataset is down (stale beats nothing)', async () => {
    const { cache, gateway, useCase } = setup(null);
    const first = setup();
    await first.useCase.load(params(GREENWICH));
    for (const c of first.cache.callsTo('write')) cache.seed(c.args[0] as never, png, TERRAIN_TTL_MS + DAY);
    const answer = value(await useCase.load(params(GREENWICH)));
    expect(gateway.callsTo('download').length).toBeGreaterThan(0);
    expect(answer.terrain.h[32 * 65 + 32]).toBe(0);
    expect(cache.callsTo('write')).toHaveLength(0);

    const fresh = setup();
    for (const c of first.cache.callsTo('write')) fresh.cache.seed(c.args[0] as never, png, TERRAIN_TTL_MS + DAY);
    value(await fresh.useCase.load(params(GREENWICH)));
    expect(fresh.cache.callsTo('write').length).toBeGreaterThan(0);
  });

  it('the TTL is 90 days', async () => {
    const { cache, gateway, useCase } = setup();
    const probe = setup();
    await probe.useCase.load(params(GREENWICH));
    for (const c of probe.cache.callsTo('write')) cache.seed(c.args[0] as never, png, TERRAIN_TTL_MS - 1);
    await useCase.load(params(GREENWICH));
    expect(gateway.callsTo('download')).toHaveLength(0);
  });

  it('what is not a Terrarium picture is never cached; with no stale file the answer is a 502 sentence', async () => {
    const { cache, useCase } = setup(null);
    expect(await useCase.load(params(GREENWICH))).toEqual({ ok: false, status: 502, error: 'The terrain service did not answer just now. Try again in a minute.' });
    expect(cache.callsTo('write')).toHaveLength(0);
  });

  it('a tile the dataset cannot be asked for (a thrown error) is logged and counts as missing', async () => {
    const { gateway, logger, useCase } = setup();
    for (let i = 0; i < 4; i++) gateway.failNext('download', new TypeError('fetch failed'));
    expect(await useCase.load(params(GREENWICH))).toMatchObject({ ok: false, status: 502 });
    expect(logger.of('error')[0]).toMatchObject({ message: 'site terrain tile:', details: ['fetch failed'] });
  });

  it('a damaged cache file is replaced, not trusted', async () => {
    const { cache, gateway, useCase } = setup();
    const probe = setup();
    await probe.useCase.load(params(GREENWICH));
    for (const c of probe.cache.callsTo('write')) cache.seed(c.args[0] as never, new TextEncoder().encode('junk'), 0);
    value(await useCase.load(params(GREENWICH)));
    expect(gateway.callsTo('download').length).toBeGreaterThan(0);
    for (const c of probe.cache.callsTo('write')) expect(await cache.read(c.args[0] as never)).toEqual(png);
  });

  it('a cache that cannot be written is logged and serving goes on', async () => {
    const { cache, logger, useCase } = setup();
    for (let i = 0; i < 4; i++) cache.failNext('write', new Error('disk full'));
    expect((await useCase.load(params(GREENWICH))).ok).toBe(true);
    expect(logger.of('error')[0]).toMatchObject({ message: 'site terrain: cache write:', details: ['disk full'] });
  });

  it('callers asking for the same tiles at once share the downloads', async () => {
    const { gateway, useCase } = setup();
    const release = gateway.holdNext('download');
    const a = useCase.load(params(GREENWICH));
    const b = useCase.load(params(GREENWICH));
    await vi.advanceTimersByTimeAsync(0);
    release();
    const [x, y] = await Promise.all([a, b]);
    expect(x).toEqual(y);
    const asked = gateway.callsTo('download').map((c) => JSON.stringify(c.args[0]));
    expect(new Set(asked).size).toBe(asked.length);
  });

  it('refuses a bad query with its sentence, asking nobody', async () => {
    const { gateway, useCase } = setup();
    expect(await useCase.load(params('lat=51&lon=0&radius=250&n=128'))).toMatchObject({ ok: false, status: 400 });
    expect(await useCase.load(params('lat=51&lon=0&radius=250'))).toMatchObject({ ok: false, status: 400 });
    expect(gateway.callsTo('download')).toHaveLength(0);
  });

  it('is a 403 with the plain sentence when downloads are switched off, before anything else', async () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    const { gateway, cache, useCase } = setup();
    expect(await useCase.load(params(GREENWICH))).toEqual({ ok: false, status: 403, error: EXTERNAL_OFF_MESSAGE });
    expect(await useCase.load(params('nonsense'))).toMatchObject({ status: 403 });
    expect(gateway.callsTo('download')).toHaveLength(0);
    expect(cache.callsTo('age')).toHaveLength(0);
  });

  it('allows 60 requests a minute of any kind, then a 429 sentence', async () => {
    const { useCase } = setup();
    for (let i = 0; i < 60; i++) expect(await useCase.load(params('x=1'))).toMatchObject({ status: 400 });
    expect(await useCase.load(params(GREENWICH))).toEqual({ ok: false, status: 429, error: 'Too many terrain requests at once. Try again in a moment.' });
    vi.setSystemTime(START + 61_000);
    expect(await useCase.load(params(GREENWICH))).toMatchObject({ ok: true });
  });

  it('downloads at most 90 tiles a minute for the whole server, then a 429 sentence', async () => {
    const { gateway, useCase } = setup();
    let last: SiteAnswer<TerrainAnswer> | undefined;
    for (let i = 0; i < 58 && (!last || last.ok); i++) last = await useCase.load(params(`lat=20&lon=${-170 + i * 6}&radius=600&n=257`));
    expect(last).toEqual({ ok: false, status: 429, error: 'The terrain service is being asked too often. Try again in a minute.' });
    expect(gateway.callsTo('download')).toHaveLength(90);
  });

  it('anything unexpected is a plain 500, logged, never sent', async () => {
    const { cache, logger, useCase } = setup();
    cache.failNext('age', new Error('EACCES secret path'));
    expect(await useCase.load(params(GREENWICH))).toEqual({ ok: false, status: 500, error: 'Something went wrong while loading the ground height.' });
    expect(logger.of('error')[0].message).toBe('site terrain:');
  });
});
