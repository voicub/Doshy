import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeSeriesRepository } from '@test/features/time-machine/domain/series.repository.fake';
import { MAX_SERIES_ENTITIES } from '@/features/time-machine/domain/series.model';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NOW = Date.UTC(2026, 5, 10, 12, 0, 30);
const MIN = 60_000;
const HOUR = 3_600_000;
const FROM = NOW - 6 * HOUR;

let repo: FakeSeriesRepository;
async function load() {
  vi.resetModules(); // a fresh cache per test
  repo = bindFake(TIME_MACHINE_TYPES.SeriesRepository, new FakeSeriesRepository());
  return import('@/features/time-machine/application/history-series.service');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  resetFakes();
});

describe('seriesKey', () => {
  it('ignores the order and repeats of the ids and the seconds of the window, and tells points apart', async () => {
    const { seriesKey } = await load();
    const a = seriesKey({ entities: ['b.x', 'a.x', 'a.x'], from: FROM, to: NOW });
    expect(seriesKey({ entities: ['a.x', 'b.x'], from: FROM + 5000, to: NOW + 5000 })).toBe(a);
    expect(seriesKey({ entities: ['a.x', 'b.x'], from: FROM, to: NOW, points: 100 })).not.toBe(a);
    expect(seriesKey({ entities: ['a.x', 'b.x'], from: FROM, to: NOW, points: 240 })).toBe(a);
    expect(seriesKey({ entities: ['a.x', 'b.x'], from: FROM - MIN, to: NOW })).not.toBe(a);
  });
});

describe('loadSeries', () => {
  it('makes one request for all the entities, with the window cut to the minute (the start down, the end up) and the ids de-duplicated', async () => {
    const { loadSeries } = await load();
    const out = await loadSeries({
      entities: ['sensor.a', 'light.b', 'sensor.a'],
      from: FROM,
      to: NOW,
      points: 100,
    });
    expect(Object.keys(out.series)).toEqual(['sensor.a', 'light.b']);
    expect(repo.callsTo('load')).toHaveLength(1);
    expect(repo.callsTo('load')[0].args[0]).toEqual({
      entities: ['sensor.a', 'light.b'],
      from: Math.floor(FROM / MIN) * MIN,
      to: Math.ceil(NOW / MIN) * MIN,
      points: 100,
    });
  });

  it('answers a repeat from the cache for 60 s, then asks again', async () => {
    const { loadSeries } = await load();
    const req = { entities: ['sensor.a'], from: FROM, to: NOW };
    const first = await loadSeries(req);
    expect(await loadSeries({ ...req, to: NOW + 10_000 })).toBe(first);
    vi.setSystemTime(NOW + 59_000);
    await loadSeries(req);
    expect(repo.callsTo('load')).toHaveLength(1);
    vi.setSystemTime(NOW + 61_000);
    await loadSeries(req);
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it('shares one request between callers that ask together', async () => {
    const { loadSeries } = await load();
    const release = repo.holdNext('load');
    const a = loadSeries({ entities: ['sensor.a'], from: FROM, to: NOW });
    const b = loadSeries({ entities: ['sensor.a'], from: FROM, to: NOW });
    release();
    expect(await a).toBe(await b);
    expect(repo.callsTo('load')).toHaveLength(1);
  });

  it('keeps 24 answers at most', async () => {
    const { loadSeries } = await load();
    for (let i = 0; i < 25; i++)
      await loadSeries({ entities: [`sensor.s${i}`], from: FROM, to: NOW });
    await loadSeries({ entities: ['sensor.s0'], from: FROM, to: NOW }); // the oldest was dropped
    await loadSeries({ entities: ['sensor.s24'], from: FROM, to: NOW }); // the newest is kept
    expect(repo.callsTo('load')).toHaveLength(26);
  });

  it('splits more than 40 entities into several requests and joins the answers', async () => {
    const { loadSeries } = await load();
    const ids = Array.from({ length: MAX_SERIES_ENTITIES + 5 }, (_, i) => `sensor.s${i}`);
    const out = await loadSeries({ entities: ids, from: FROM, to: NOW });
    expect(
      repo.callsTo('load').map((c) => (c.args[0] as { entities: string[] }).entities.length),
    ).toEqual([MAX_SERIES_ENTITIES, 5]);
    expect(Object.keys(out.series)).toEqual(ids);
  });

  it('does not keep a failure', async () => {
    const { loadSeries } = await load();
    repo.failNext('load', new Error('Home Assistant HTTP 500'));
    await expect(loadSeries({ entities: ['sensor.a'], from: FROM, to: NOW })).rejects.toThrow(
      'Home Assistant HTTP 500',
    );
    await expect(
      loadSeries({ entities: ['sensor.a'], from: FROM, to: NOW }),
    ).resolves.toMatchObject({ series: { 'sensor.a': {} } });
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it("stops this caller's wait on abort without cancelling the shared request", async () => {
    const { loadSeries } = await load();
    const release = repo.holdNext('load');
    const ctl = new AbortController();
    const req = { entities: ['sensor.a'], from: FROM, to: NOW };
    const aborted = loadSeries(req, ctl.signal);
    const other = loadSeries(req);
    ctl.abort();
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    release();
    await expect(other).resolves.toMatchObject({ series: { 'sensor.a': {} } });
    expect(repo.callsTo('load')).toHaveLength(1);
    expect(repo.callsTo('load')[0].args[1]).toBeUndefined(); // the repository never sees a caller's signal
  });

  it('rejects at once for a signal that is already aborted', async () => {
    const { loadSeries } = await load();
    const ctl = new AbortController();
    ctl.abort();
    await expect(
      loadSeries({ entities: ['sensor.a'], from: FROM, to: NOW }, ctl.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('forgets everything on clearSeriesCache', async () => {
    const { loadSeries, clearSeriesCache } = await load();
    const req = { entities: ['sensor.a'], from: FROM, to: NOW };
    await loadSeries(req);
    clearSeriesCache();
    await loadSeries(req);
    expect(repo.callsTo('load')).toHaveLength(2);
  });
});
