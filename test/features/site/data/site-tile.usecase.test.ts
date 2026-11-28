import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeSiteTileCache } from '@test/features/site/domain/site-tile.repository.fake';
import { FakeSiteTileGateway } from '@test/features/site/domain/site-tile.gateway.fake';
import { JPEG, JUNK } from '@test/features/site/domain/site-tile.fixture';
import { SiteTileUseCase } from '@/features/site/data/site-tile.usecase';
import { EXTERNAL_OFF_MESSAGE } from '@/core/utils/external-data.utils';
import { OSM_CREDIT, layerProvider, tileProvider } from '@/features/site/domain/site-tiles.utils';

const START = Date.parse('2026-06-01T12:00:00Z');
const SAT = tileProvider({});
const STREETS = layerProvider('streets', {}).provider;
const TOO_MANY = 'Too many pictures asked for at once. Try again in a moment.';

function setup(picture: Uint8Array | null = JPEG) {
  const cache = new FakeSiteTileCache();
  const gateway = new FakeSiteTileGateway(picture);
  const logger = new FakeLoggerService();
  return { cache, gateway, logger, useCase: new SiteTileUseCase(cache, gateway, logger) };
}

describe('SiteTileUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    for (const name of ['SITE_TILE_URL', 'SITE_TILE_MAX_ZOOM', 'SITE_TILE_CREDIT', 'DOSHY_EXTERNAL_DATA']) vi.stubEnv(name, '');
  });
  afterEach(() => vi.useRealTimers());

  it('downloads a satellite tile once, answers it with its type, credit and deepest zoom, then serves it from the cache', async () => {
    const { cache, gateway, useCase } = setup();
    const answer = await useCase.load(null, '17', '74114', '45745');
    expect(answer).toEqual({ ok: true, bytes: JPEG, type: 'image/jpeg', credit: SAT.credit, maxZoom: 17 });
    expect(gateway.callsTo('download')[0].args).toEqual([SAT, { z: 17, x: 74114, y: 45745 }]);
    expect(cache.files.size).toBe(1);
    expect(await useCase.load(null, '17', '74114', '45745')).toMatchObject({ ok: true });
    expect(gateway.callsTo('download')).toHaveLength(1);
  });

  it('the environment picks the satellite provider', async () => {
    vi.stubEnv('SITE_TILE_URL', 'https://tiles.example.org/{z}/{x}/{y}.jpg');
    vi.stubEnv('SITE_TILE_MAX_ZOOM', '19');
    vi.stubEnv('SITE_TILE_CREDIT', 'Aerial Example');
    const { gateway, useCase } = setup();
    expect(await useCase.load('satellite', '19', '1', '2')).toMatchObject({ ok: true, credit: 'Aerial Example', maxZoom: 19 });
    expect(gateway.callsTo('download')[0].args[0]).toMatchObject({ template: 'https://tiles.example.org/{z}/{x}/{y}.jpg' });
  });

  it('the street layer is always OpenStreetMap, whatever the environment says', async () => {
    vi.stubEnv('SITE_TILE_URL', 'https://evil.example/{z}/{x}/{y}');
    const { gateway, useCase } = setup();
    expect(await useCase.load('streets', '19', '1', '1')).toMatchObject({ ok: true, credit: OSM_CREDIT, maxZoom: 19 });
    expect(gateway.callsTo('download')[0].args[0]).toEqual(STREETS);
  });

  it('the street layer is a 403 with the plain sentence when downloads are switched off; the satellite one is not', async () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    const { gateway, useCase } = setup();
    expect(await useCase.load('streets', '3', '1', '1')).toEqual({ ok: false, status: 403, error: EXTERNAL_OFF_MESSAGE });
    expect(gateway.callsTo('download')).toHaveLength(0);
    expect(await useCase.load(null, '3', '1', '1')).toMatchObject({ ok: true });
  });

  it('a tile deeper than the provider has is a 404, a tile that cannot exist is a 400, both naming the deepest zoom', async () => {
    const { gateway, useCase } = setup();
    const deep = await useCase.load(null, '18', '1', '1');
    expect(deep).toEqual({ ok: false, status: 404, error: 'That map tile does not exist.', headers: { 'x-tile-max-zoom': '17' } });
    for (const [z, x, y] of [['3', '8', '0'], ['3', '0', '8'], ['abc', '1', '1'], ['17', '-1', '1'], ['17', '1.5', '1'], ['17', '../1', '1']]) {
      expect(await useCase.load(null, z, x, y)).toMatchObject({ ok: false, status: 400, headers: { 'x-tile-max-zoom': '17' } });
    }
    expect(await useCase.load(null, '99999999', '1', '1')).toMatchObject({ status: 404 });
    expect(await useCase.load('streets', '20', '1', '1')).toMatchObject({ status: 404, headers: { 'x-tile-max-zoom': '19' } });
    expect(gateway.callsTo('download')).toHaveLength(0);
  });

  it('a damaged cache file is fetched again and replaced', async () => {
    const { cache, gateway, useCase } = setup();
    cache.seed(SAT, { z: 5, x: 1, y: 1 }, JUNK);
    expect(await useCase.load(null, '5', '1', '1')).toMatchObject({ ok: true, type: 'image/jpeg' });
    expect(gateway.callsTo('download')).toHaveLength(1);
    expect(await cache.read(SAT, { z: 5, x: 1, y: 1 })).toEqual(JPEG);
  });

  it('answers the 502 sentence when the provider gave nothing usable, and caches nothing', async () => {
    const { cache, useCase } = setup(null);
    expect(await useCase.load(null, '5', '1', '1')).toEqual({ ok: false, status: 502, error: 'The satellite picture service did not answer. Try again later.' });
    expect(cache.callsTo('write')).toHaveLength(0);
  });

  it('a provider that cannot be reached is logged and answers the same 502', async () => {
    const { gateway, logger, useCase } = setup();
    gateway.failNext('download', new TypeError('fetch failed'));
    expect(await useCase.load(null, '5', '1', '1')).toMatchObject({ ok: false, status: 502 });
    expect(logger.of('error')[0]).toMatchObject({ message: 'site tile:', details: ['fetch failed'] });
  });

  it('a cache that cannot be written is logged and the picture is served anyway', async () => {
    const { cache, logger, useCase } = setup();
    cache.failNext('write', new Error('disk full'));
    expect(await useCase.load(null, '5', '1', '1')).toMatchObject({ ok: true });
    expect(logger.of('error')[0]).toMatchObject({ message: 'site tile cache:', details: ['disk full'] });
  });

  it('callers asking for the same tile at once share one download', async () => {
    const { gateway, useCase } = setup();
    const release = gateway.holdNext('download');
    const a = useCase.load(null, '5', '1', '1');
    const b = useCase.load(null, '5', '1', '1');
    await vi.advanceTimersByTimeAsync(0);
    release();
    expect(await Promise.all([a, b])).toEqual([expect.objectContaining({ ok: true }), expect.objectContaining({ ok: true })]);
    expect(gateway.callsTo('download')).toHaveLength(1);
  });

  it('allows 150 provider downloads a minute, then a 429 sentence; cached tiles stay free', async () => {
    const { gateway, useCase } = setup();
    for (let i = 0; i < 150; i++) expect(await useCase.load(null, '17', String(i), '1')).toMatchObject({ ok: true });
    expect(await useCase.load(null, '17', '150', '1')).toEqual({ ok: false, status: 429, error: TOO_MANY });
    expect(await useCase.load(null, '17', '0', '1')).toMatchObject({ ok: true });
    expect(gateway.callsTo('download')).toHaveLength(150);
    vi.setSystemTime(START + 61_000);
    expect(await useCase.load(null, '17', '150', '1')).toMatchObject({ ok: true });
  });

  it('allows 600 requests a minute of any kind, then a 429 sentence', async () => {
    const { useCase } = setup();
    for (let i = 0; i < 600; i++) expect(await useCase.load(null, 'x', '1', '1')).toMatchObject({ status: 400 });
    expect(await useCase.load(null, '3', '1', '1')).toEqual({ ok: false, status: 429, error: TOO_MANY });
  });
});
