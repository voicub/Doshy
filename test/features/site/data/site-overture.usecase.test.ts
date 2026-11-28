import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteOvertureGateway } from '@/features/site/data/site-overture.gateway';
import { SiteOvertureRepository } from '@/features/site/data/site-overture.repository';
import { SiteOvertureUseCase } from '@/features/site/data/site-overture.usecase';
import { EXTERNAL_OFF_MESSAGE } from '@/core/utils/external-data.utils';
import { OVERTURE_ATTRIBUTION, RELEASE_TTL_MS } from '@/features/site/domain/site-overture.constants';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeSiteOvertureCache } from '@test/features/site/domain/site-overture.repository.fake';
import { FakeSiteOvertureGateway } from '@test/features/site/domain/site-overture.gateway.fake';
import { mvtLayer, mvtTile } from '@test/features/site/domain/site-overture.fixture';
import {
  ARCHIVE_URL,
  HOME_TILE,
  HOUSE_A,
  HOUSE_B,
  RELEASE,
  emptyArchive,
  fakeOverture,
  house,
  overtureParams,
  siteArchive,
  siteTiles,
} from '@test/features/site/domain/site-overture-upstream.fixture';
import type { OvertureAnswer } from '@/features/site/domain/site-external.utils';
import type { SiteAnswer } from '@/features/site/domain/site-answer.model';

const NOW = 1_800_000_000_000;
const RELEASE_INFO = { release: RELEASE, url: ARCHIVE_URL };
const TWO_HOUSES = () => [house(HOUSE_A, 100, 100), house(HOUSE_B, 250, 100, { height: -1, num_floors: 4 })];

/** `null` is an archive that cannot be read. */
function setup(archive: Uint8Array | null = siteArchive(TWO_HOUSES())) {
  const cache = new FakeSiteOvertureCache();
  const gateway = new FakeSiteOvertureGateway(RELEASE_INFO, archive ?? undefined);
  const logger = new FakeLoggerService();
  const useCase = new SiteOvertureUseCase(cache, gateway, logger);
  return { cache, gateway, logger, useCase, load: (query?: string) => useCase.load(overtureParams(query)) };
}

function value(answer: SiteAnswer<OvertureAnswer>): OvertureAnswer {
  if (!answer.ok) throw new Error(`refused: ${answer.status} ${answer.error}`);
  return answer.value;
}

const headerReads = (gateway: FakeSiteOvertureGateway) =>
  gateway.callsTo('readRange').filter((c) => c.args[1] === 0 && c.args[2] === 127);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('SiteOvertureUseCase: refusals before anything is read', () => {
  it('answers 403 with the plain sentence when downloads from the internet are switched off', async () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    const t = setup();

    expect(await t.load()).toEqual({ ok: false, status: 403, error: EXTERNAL_OFF_MESSAGE });
    expect(t.gateway.calls).toHaveLength(0);
    expect(t.cache.calls).toHaveLength(0);
  });

  it('answers 429 once more than 30 requests came in a minute, cached or not, and recovers after the minute', async () => {
    const t = setup();
    for (let i = 0; i < 30; i++) expect((await t.load('lat=x&lon=0&radius=250')).ok).toBe(false);

    expect(await t.load()).toEqual({
      ok: false,
      status: 429,
      error: 'Too many building requests at once. Try again in a moment.',
    });
    expect(t.gateway.calls).toHaveLength(0);

    vi.advanceTimersByTime(60_000);
    expect((await t.load()).ok).toBe(true);
  });

  it('is the data route query: plain decimals and a radius in range, or a 400 sentence', async () => {
    const t = setup();
    for (const bad of ['lat=x&lon=0&radius=250', 'lat=51&lon=0&radius=5', 'lat=51&lon=0', 'lat=91&lon=0&radius=250']) {
      const answer = await t.load(bad);
      expect(answer.ok, bad).toBe(false);
      expect(answer, bad).toMatchObject({ status: 400, error: expect.any(String) });
    }
    expect(t.gateway.calls).toHaveLength(0);
  });

  it('answers 400 when the area would need too many tiles', async () => {
    const t = setup();

    expect(await t.load('lat=85&lon=0&radius=600')).toEqual({
      ok: false,
      status: 400,
      error: 'That area needs too many building tiles.',
    });
    expect(t.gateway.calls).toHaveLength(0);
  });
});

describe('SiteOvertureUseCase: a site load', () => {
  it('reads the tiles the site needs, maps the buildings and keeps every tile in the cache', async () => {
    const t = setup();

    const a = value(await t.load());

    expect(a).toMatchObject({ release: RELEASE, failed: 0, tiles: siteTiles().length, attribution: OVERTURE_ATTRIBUTION });
    expect(a.buildings).toHaveLength(2);
    expect(a.withHeight).toBe(2);
    expect(a.buildings.every((b) => b.from === 'overture' && b.ring.length >= 3)).toBe(true);
    for (const id of siteTiles()) expect(t.cache.hasTile(RELEASE, id)).toBe(true);
  });

  it('reads the archive header and root once for all the tiles of a load', async () => {
    const t = setup();

    await t.load();

    expect(headerReads(t.gateway)).toHaveLength(1);
    expect(t.gateway.callsTo('discoverRelease')).toHaveLength(1);
  });

  it('serves the second load from memory and the cache: no request to Overture at all', async () => {
    const t = setup();
    const a = value(await t.load());
    const asked = t.gateway.calls.length;

    const b = value(await t.load());

    expect(t.gateway.calls).toHaveLength(asked);
    expect(b.buildings).toEqual(a.buildings);
  });

  it('serves the tiles of a cache that was filled before a restart without asking Overture', async () => {
    const t = setup();
    await t.load();
    const restarted = new SiteOvertureUseCase(t.cache, t.gateway, t.logger);
    const asked = t.gateway.calls.length;

    expect(value(await restarted.load(overtureParams())).buildings).toHaveLength(2);

    expect(t.gateway.callsTo('discoverRelease')).toHaveLength(1);
    expect(t.gateway.calls).toHaveLength(asked);
  });

  it('uses a tile from the cache without opening the archive', async () => {
    const t = setup(null);
    const tile = mvtTile([mvtLayer('building', TWO_HOUSES())]);
    for (const id of siteTiles()) t.cache.seedTile(RELEASE, id, id.x === HOME_TILE.x && id.y === HOME_TILE.y ? tile : new Uint8Array());

    expect(value(await t.load()).buildings).toHaveLength(2);

    expect(t.gateway.callsTo('readRange')).toHaveLength(0);
  });

  it('reads the archive again for a tile whose cached file expired', async () => {
    const t = setup();
    for (const id of siteTiles()) t.cache.seedTile(RELEASE, id, new Uint8Array(), NOW - 31 * 24 * 3600_000);

    expect(value(await t.load()).buildings).toHaveLength(2);

    expect(t.gateway.callsTo('readRange').length).toBeGreaterThan(0);
  });

  it('remembers a tile the archive does not have (no buildings there) as empty', async () => {
    const t = setup(emptyArchive());

    const a = value(await t.load());

    expect(a).toMatchObject({ buildings: [], failed: 0, tiles: siteTiles().length });
    expect(t.cache.tileBytes(RELEASE, siteTiles()[0])).toEqual(new Uint8Array());
    const asked = t.gateway.callsTo('readRange').length;
    await t.load();
    expect(t.gateway.callsTo('readRange')).toHaveLength(asked);
  });

  it('skips a tile that failed while others worked and counts it in `failed`', async () => {
    const t = setup(null);
    const [missing, ...rest] = siteTiles();
    for (const id of rest) t.cache.seedTile(RELEASE, id, new Uint8Array());

    const a = value(await t.load());

    expect(a).toMatchObject({ failed: 1, tiles: rest.length });
    expect(t.cache.hasTile(RELEASE, missing)).toBe(false);
  });

  it('still answers when the cache cannot be written, and logs it', async () => {
    const t = setup();
    t.cache.failNext('writeTile', new Error('disk full'));

    expect(value(await t.load()).failed).toBe(0);

    expect(t.logger.of('error').map((e) => [e.message, e.details])).toEqual([
      ['site overture: cache write:', ['disk full']],
    ]);
  });
});

describe('SiteOvertureUseCase: when Overture cannot be read', () => {
  it('answers 502 with the sentence of the first tile when no tile could be read, caching nothing', async () => {
    const t = setup(null);

    expect(await t.load()).toEqual({ ok: false, status: 502, error: 'Overture Maps did not answer.' });
    for (const id of siteTiles()) expect(t.cache.hasTile(RELEASE, id)).toBe(false);
  });

  it('answers 502 with a plain sentence when a tile fails in a way that is not a refusal', async () => {
    const t = setup();
    t.gateway.failNext('readRange', new TypeError('fetch failed'));
    t.gateway.archive = undefined;

    expect(await t.load()).toEqual({ ok: false, status: 502, error: 'Overture Maps could not be read just now.' });
  });

  it('answers 502 with the catalogue sentence when no release can be found', async () => {
    const t = setup();
    t.gateway.release = undefined;

    expect(await t.load()).toEqual({
      ok: false,
      status: 502,
      error: 'Overture Maps did not name a current release.',
    });
  });

  it('answers 502 "could not be reached" when the catalogue fails without a sentence', async () => {
    const t = setup();
    t.gateway.failNext('discoverRelease', new TypeError('fetch failed'));

    expect(await t.load()).toEqual({ ok: false, status: 502, error: 'Overture Maps could not be reached.' });
  });

  it('answers a generic 500 and logs the cause when something unexpected breaks', async () => {
    const t = setup();
    const boom = new Error('disk exploded');
    t.cache.failNext('readLatest', boom);

    expect(await t.load()).toEqual({
      ok: false,
      status: 500,
      error: 'Something went wrong while loading the Overture Maps buildings.',
    });
    expect(t.logger.of('error')).toEqual([{ level: 'error', message: 'site overture:', details: [boom] }]);
  });
});

describe('SiteOvertureUseCase: the release', () => {
  it('is looked up once and remembered for a day in memory and on disk, then looked up again', async () => {
    const t = setup();
    await t.load();
    expect(t.cache.latest).toEqual({ at: NOW, release: RELEASE_INFO });

    vi.setSystemTime(NOW + RELEASE_TTL_MS - 1);
    await t.load();
    expect(t.gateway.callsTo('discoverRelease')).toHaveLength(1);

    vi.setSystemTime(NOW + RELEASE_TTL_MS);
    await t.load();
    expect(t.gateway.callsTo('discoverRelease')).toHaveLength(2);
  });

  it('is taken from the disk file when it is young, without asking Overture', async () => {
    const t = setup();
    t.cache.latest = { at: NOW - 3600_000, release: RELEASE_INFO };

    await t.load();

    expect(t.gateway.callsTo('discoverRelease')).toHaveLength(0);
  });

  it('falls back to the stale release on disk when the catalogue is down', async () => {
    const t = setup();
    t.cache.latest = { at: NOW - 3 * RELEASE_TTL_MS, release: RELEASE_INFO };
    t.gateway.release = undefined;

    expect(value(await t.load()).release).toBe(RELEASE);
  });
});

describe('SiteOvertureUseCase: with the real cache and gateway', () => {
  let dir: string;
  beforeEach(async () => {
    vi.useRealTimers();
    dir = await mkdtemp(join(tmpdir(), 'doshy-overture-uc-'));
    vi.stubEnv('HOUSEY_SITE_CACHE', dir);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const real = () => new SiteOvertureUseCase(new SiteOvertureRepository(), new SiteOvertureGateway(), new FakeLoggerService());

  it('reads the site from a stubbed Overture, keeps it on disk, and a restart makes no request at all', async () => {
    const net = fakeOverture(siteArchive(TWO_HOUSES()));
    vi.stubGlobal('fetch', vi.fn(net.fetchFn));

    const a = value(await real().load(overtureParams()));

    expect(a).toMatchObject({ release: RELEASE, failed: 0, tiles: siteTiles().length });
    expect(a.buildings).toHaveLength(2);
    expect(net.urls.every((u) => u.startsWith('https://stac.overturemaps.org/') || u === ARCHIVE_URL)).toBe(true);
    expect((await stat(new SiteOvertureRepository().tileFile(RELEASE, siteTiles()[0]))).isFile()).toBe(true);

    const before = net.urls.length;
    const b = value(await real().load(overtureParams()));
    expect(net.urls).toHaveLength(before);
    expect(b.buildings).toEqual(a.buildings);
  });

  it('answers 502 and caches no tile when the archive answers with errors', async () => {
    const net = fakeOverture(siteArchive(TWO_HOUSES()), { failArchive: true });
    vi.stubGlobal('fetch', vi.fn(net.fetchFn));

    expect(await real().load(overtureParams())).toMatchObject({ ok: false, status: 502, error: expect.stringMatching(/Overture/) });
    await expect(stat(new SiteOvertureRepository().tileFile(RELEASE, siteTiles()[0]))).rejects.toThrow();
  });

  it('answers 502 when Overture cannot be reached at all', async () => {
    vi.stubGlobal('fetch', vi.fn(fakeOverture(emptyArchive(), { offline: true }).fetchFn));

    expect(await real().load(overtureParams())).toMatchObject({ ok: false, status: 502 });
  });

  it('answers a SiteError sentence when the catalogue names no release', async () => {
    vi.stubGlobal('fetch', vi.fn(fakeOverture(emptyArchive(), { stac: { root: {} } }).fetchFn));

    expect(await real().load(overtureParams())).toMatchObject({ ok: false, status: 502 });
  });
});
