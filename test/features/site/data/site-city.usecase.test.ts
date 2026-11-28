import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteCityUseCase } from '@/features/site/data/site-city.usecase';
import { CITY_TTL_MS } from '@/features/site/domain/site-city.model';
import { SiteError } from '@/features/site/domain/site.errors';
import type { CityModel } from '@/features/site/domain/site-city.model';
import type { SiteAnswer } from '@/features/site/domain/site-answer.model';
import { cityKey, cityMeta, cityTileRange, type CityQuery } from '@/features/site/domain/site-city.utils';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { CITY_OBJ, FakeSiteCityGateway } from '@test/features/site/domain/site-city.gateway.fake';
import { FakeSiteCityCache } from '@test/features/site/domain/site-city.repository.fake';

const KEY = 'sekret123KEY';
const same = (n: number) => `lat=${45 + n}&lon=4.85&tiles=3`;

function setup() {
  const cache = new FakeSiteCityCache();
  const gateway = new FakeSiteCityGateway();
  const logger = new FakeLoggerService();
  const useCase = new SiteCityUseCase(cache, gateway, logger);
  const load = (query: string, explicit = true) => useCase.load(new URLSearchParams(query), explicit);
  return { cache, gateway, logger, useCase, load };
}

function model(answer: SiteAnswer<CityModel>): CityModel {
  if (!answer.ok) throw new Error(`refused: ${answer.status} ${answer.error}`);
  return answer.value;
}

/** The cache key a query lands on. */
function keyOf(query: string): string {
  const q = { lat: 0, lon: 0, tiles: 3, terrain: false, roads: true, fresh: false } satisfies CityQuery;
  const params = new URLSearchParams(query);
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  return cityKey(cityTileRange(lat, lon, q.tiles), q);
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

beforeEach(() => {
  vi.stubEnv('NEXTZEN_API_KEY', KEY);
});
afterEach(() => vi.useRealTimers());

describe('SiteCityUseCase: the query', () => {
  it('answers a 400 sentence for a bad query without touching the cache or Vectiler', async () => {
    const t = setup();

    for (const bad of ['lat=x&lon=0&tiles=3', 'lat=45&lon=4&tiles=4', 'lat=45&lon=4&tiles=3&roads=2']) {
      expect(await t.load(bad), bad).toMatchObject({ ok: false, status: 400, error: expect.any(String) });
    }
    expect(t.cache.calls).toHaveLength(0);
    expect(t.gateway.calls).toHaveLength(0);
  });
});

describe('SiteCityUseCase: a miss', () => {
  it('runs Vectiler once with the parsed query and the key, caches the gzip and answers it with the meta', async () => {
    const t = setup();

    const r = model(await t.load(same(1)));

    expect(gunzipSync(r.gz).toString()).toBe(CITY_OBJ);
    expect(r.meta).toEqual(cityMeta(cityTileRange(46, 4.85, 3), { terrain: false, roads: true }));
    expect(t.gateway.callsTo('run')).toHaveLength(1);
    expect(t.gateway.callsTo('run')[0].args).toEqual([
      { lat: 46, lon: 4.85, tiles: 3, terrain: false, roads: true, fresh: false },
      KEY,
    ]);
    expect(t.cache.keys()).toEqual([keyOf(same(1))]);
  });

  it('still answers when the cache cannot be written, and logs it', async () => {
    const t = setup();
    t.cache.failNext('write', new Error('disk full'));

    expect((await t.load(same(1))).ok).toBe(true);

    expect(t.logger.of('error').map((e) => [e.message, e.details])).toEqual([['site city: cache write:', ['disk full']]]);
  });
});

describe('SiteCityUseCase: the cache', () => {
  it('serves the second call from the cache without Vectiler and without needing the key', async () => {
    const t = setup();
    await t.load(same(1));
    vi.stubEnv('NEXTZEN_API_KEY', undefined);

    const r = model(await t.load(same(1)));

    expect(t.gateway.callsTo('run')).toHaveLength(1);
    expect(gunzipSync(r.gz).toString()).toBe(CITY_OBJ);
  });

  it('lets homes in the same tiles share one cached file', async () => {
    const t = setup();
    await t.load('lat=45.75&lon=4.85&tiles=3');

    await t.load('lat=45.7501&lon=4.8501&tiles=3');

    expect(t.gateway.callsTo('run')).toHaveLength(1);
  });

  it('rebuilds a file older than 30 days', async () => {
    const t = setup();
    t.cache.seed(keyOf(same(1)), gzipSync('old'), Date.now() - CITY_TTL_MS - 1000);

    await t.load(same(1));

    expect(t.gateway.callsTo('run')).toHaveLength(1);
  });

  it('rebuilds a cached file that is not gzip', async () => {
    const t = setup();
    t.cache.seed(keyOf(same(1)), new TextEncoder().encode('garbage'));

    const r = model(await t.load(same(1)));

    expect(t.gateway.callsTo('run')).toHaveLength(1);
    expect(gunzipSync(r.gz).toString()).toBe(CITY_OBJ);
  });

  it('skips the cache for fresh=1, but only when the dashboard itself asked', async () => {
    const t = setup();
    await t.load(same(1));

    await t.load(`${same(1)}&fresh=1`, false);
    expect(t.gateway.callsTo('run')).toHaveLength(1);

    await t.load(`${same(1)}&fresh=1`, true);
    expect(t.gateway.callsTo('run')).toHaveLength(2);
  });

  it('does not spend the run limit on cached answers', async () => {
    const t = setup();
    for (let i = 0; i < 10; i++) t.cache.seed(keyOf(same(i)), gzipSync('x'));

    for (let i = 0; i < 10; i++) expect((await t.load(same(i))).ok).toBe(true);

    expect(t.gateway.calls).toHaveLength(0);
  });
});

describe('SiteCityUseCase: sharing and ordering of runs', () => {
  it('lets two concurrent calls for the same tiles share one run and one answer', async () => {
    const t = setup();
    const release = t.gateway.holdNext('run');

    const both = Promise.all([t.load(same(1)), t.load(same(1))]);
    await settle();
    release();
    const [a, b] = await both;

    expect(t.gateway.callsTo('run')).toHaveLength(1);
    expect(model(a)).toBe(model(b));
  });

  it('runs different tiles one at a time', async () => {
    const t = setup();
    const release = t.gateway.holdNext('run');

    const all = Promise.all([t.load(same(1)), t.load(same(2)), t.load(same(3))]);
    await settle();
    expect(t.gateway.callsTo('run')).toHaveLength(1);
    release();
    await all;

    expect(t.gateway.callsTo('run')).toHaveLength(3);
    expect(t.gateway.peak).toBe(1);
  });

  it('goes on with the next run after one failed', async () => {
    const t = setup();
    t.gateway.failNext('run', new SiteError(502, 'first failed'));

    const [a, b] = await Promise.all([t.load(same(1)), t.load(same(2))]);

    expect(a).toEqual({ ok: false, status: 502, error: 'first failed' });
    expect(b.ok).toBe(true);
  });
});

describe('SiteCityUseCase: refusals', () => {
  it.each([undefined, '  ', '--evil', 'a b'])('answers 503 and runs nothing when the key is %j', async (key) => {
    const t = setup();
    vi.stubEnv('NEXTZEN_API_KEY', key);

    expect(await t.load(same(1))).toMatchObject({ ok: false, status: 503, error: expect.stringMatching(/NEXTZEN_API_KEY/) });

    expect(t.gateway.calls).toHaveLength(0);
  });

  it('answers 429 once more than 6 runs reached Nextzen in a minute, and recovers with the next minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(1_800_000_000_000);
      const t = setup();
      for (let i = 0; i < 6; i++) expect((await t.load(same(i))).ok).toBe(true);

      const busy = await t.load(same(6));

      expect(busy).toMatchObject({ ok: false, status: 429, error: expect.stringMatching(/too often/) });
      expect(t.gateway.callsTo('run')).toHaveLength(6);
      vi.setSystemTime(1_800_000_000_000 + 60_000);
      expect((await t.load(same(6))).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SiteCityUseCase: failures', () => {
  it('relays the sentence and status of a run that failed, caches nothing, and tries again on the next call', async () => {
    const t = setup();
    t.gateway.failNext('run', new SiteError(504, 'Building the city model took too long and was stopped. Try the smaller size.'));

    expect(await t.load(same(1))).toEqual({
      ok: false,
      status: 504,
      error: 'Building the city model took too long and was stopped. Try the smaller size.',
    });
    expect(t.cache.keys()).toEqual([]);

    expect((await t.load(same(1))).ok).toBe(true);
    expect(t.gateway.callsTo('run')).toHaveLength(2);
  });

  it('turns an unexpected error into the generic 500 and logs a text without the key', async () => {
    const t = setup();
    t.gateway.failNext('run', new Error(`Command failed: vectiler --apikey ${KEY} api_key=${KEY}`));

    const answer = await t.load(same(1));

    expect(answer).toEqual({ ok: false, status: 500, error: 'Something went wrong while building the city model.' });
    const logged = t.logger.of('error');
    expect(logged).toHaveLength(1);
    expect(logged[0].message).toBe('site city:');
    expect(JSON.stringify(logged)).not.toContain(KEY);
  });

  it('answers the generic 500 and logs the cause when the cache itself breaks', async () => {
    const t = setup();
    const boom = new Error('disk exploded');
    t.cache.failNext('read', boom);

    expect(await t.load(same(1))).toEqual({ ok: false, status: 500, error: 'Something went wrong while building the city model.' });
    expect(t.logger.of('error')).toEqual([{ level: 'error', message: 'site city:', details: [boom] }]);
  });
});
