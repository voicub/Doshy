import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeSiteDataCache } from '@test/features/site/domain/site-data.repository.fake';
import { FakeSiteDataGateway } from '@test/features/site/domain/site-data.gateway.fake';
import { SiteDataUseCase } from '@/features/site/data/site-data.usecase';
import { CACHE_TTL_MS, PARTIAL_TTL_MS } from '@/features/site/domain/site-data.constants';
import { SiteError } from '@/features/site/domain/site.errors';

const params = (s: string) => new URLSearchParams(s);
const PLACE = 'lat=51.4779&lon=-0.0015&radius=150';
const START = Date.parse('2026-06-01T12:00:00Z');

function setup() {
  const cache = new FakeSiteDataCache();
  const gateway = new FakeSiteDataGateway();
  const logger = new FakeLoggerService();
  return { cache, gateway, logger, useCase: new SiteDataUseCase(cache, gateway, logger) };
}

describe('SiteDataUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => vi.useRealTimers());

  it.each(['', 'lat=47&lon=23', 'lat=91&lon=0&radius=250', 'lat=47&lon=23&radius=99', 'lat=47&lon=23&radius=250;drop'])('refuses the query %j with a sentence and asks nobody', async (query) => {
    const { gateway, cache, useCase } = setup();
    const answer = await useCase.load(params(query), true);
    expect(answer).toMatchObject({ ok: false, status: 400 });
    expect(typeof (answer as { error: string }).error).toBe('string');
    expect(gateway.callsTo('build')).toHaveLength(0);
    expect(cache.callsTo('read')).toHaveLength(0);
  });

  it('builds the place at its rounded key, caches it, and serves the next caller of the same place from the cache', async () => {
    const { cache, gateway, useCase } = setup();
    const first = await useCase.load(params(PLACE), false);
    expect(first).toMatchObject({ ok: true, value: { center: { lat: 51.4779, lon: -0.0015 }, radius: 150, fetchedAt: START } });
    expect(gateway.callsTo('build')[0].args).toEqual([51.4779, -0.0015, 150, START]);
    expect([...cache.entries.keys()]).toEqual(['51.47790_-0.00150_r150']);
    const second = await useCase.load(params('lat=51.4779&lon=-0.0015&radius=140'), false);
    expect(gateway.callsTo('build')).toHaveLength(1);
    expect(second).toEqual(first);
  });

  it('the radius is rounded up to a 50 m step before the gateway is asked', async () => {
    const { gateway, useCase } = setup();
    await useCase.load(params('lat=51.4779&lon=-0.0015&radius=251'), false);
    expect(gateway.callsTo('build')[0].args[2]).toBe(300);
  });

  it('fresh=1 skips the cache only when the dashboard itself asked', async () => {
    const { gateway, useCase } = setup();
    await useCase.load(params(PLACE), true);
    await useCase.load(params(`${PLACE}&fresh=1`), false);
    expect(gateway.callsTo('build')).toHaveLength(1);
    await useCase.load(params(`${PLACE}&fresh=1`), true);
    expect(gateway.callsTo('build')).toHaveLength(2);
  });

  it('two callers asking for the same place at once share one fetch', async () => {
    const { gateway, useCase } = setup();
    const release = gateway.holdNext('build');
    const a = useCase.load(params(PLACE), false);
    const b = useCase.load(params(PLACE), false);
    await vi.advanceTimersByTimeAsync(0);
    release();
    const [x, y] = await Promise.all([a, b]);
    expect(gateway.callsTo('build')).toHaveLength(1);
    expect(x).toEqual(y);
  });

  it('a complete answer lives 30 days, a partial one 10 minutes', async () => {
    const { gateway, useCase } = setup();
    await useCase.load(params(PLACE), false);
    vi.setSystemTime(START + CACHE_TTL_MS - 1);
    await useCase.load(params(PLACE), false);
    expect(gateway.callsTo('build')).toHaveLength(1);
    vi.setSystemTime(START + CACHE_TTL_MS + 1);
    await useCase.load(params(PLACE), false);
    expect(gateway.callsTo('build')).toHaveLength(2);

    gateway.complete = false;
    const other = 'lat=10.5&lon=20.5&radius=100';
    vi.setSystemTime(START);
    await useCase.load(params(other), false);
    vi.setSystemTime(START + PARTIAL_TTL_MS - 1);
    await useCase.load(params(other), false);
    expect(gateway.callsTo('build')).toHaveLength(3);
    vi.setSystemTime(START + PARTIAL_TTL_MS + 1);
    await useCase.load(params(other), false);
    expect(gateway.callsTo('build')).toHaveLength(4);
  });

  it('allows 4 upstream fetches a minute for the whole server, then a 429 sentence; cached answers stay free', async () => {
    const { gateway, useCase } = setup();
    for (let i = 0; i < 4; i++) expect((await useCase.load(params(`lat=1${i}&lon=20&radius=100`), false)).ok).toBe(true);
    expect(await useCase.load(params('lat=30&lon=20&radius=100'), false)).toEqual({ ok: false, status: 429, error: 'The map services are being asked too often. Try again in a minute.' });
    expect((await useCase.load(params('lat=10&lon=20&radius=100'), false)).ok).toBe(true);
    expect(gateway.callsTo('build')).toHaveLength(4);
    vi.setSystemTime(START + 61_000);
    expect((await useCase.load(params('lat=30&lon=20&radius=100'), false)).ok).toBe(true);
  });

  it('a cache that cannot be written is logged, never fatal', async () => {
    const { cache, logger, useCase } = setup();
    cache.failNext('write', new Error('disk full'));
    expect((await useCase.load(params(PLACE), false)).ok).toBe(true);
    expect(logger.of('error')[0]).toMatchObject({ message: 'site data: cache write:', details: ['disk full'] });
  });

  it('keeps the status and sentence of a SiteError from the gateway', async () => {
    const { gateway, useCase } = setup();
    gateway.failNext('build', new SiteError(502, 'The map services did not answer just now. Try again in a minute.'));
    expect(await useCase.load(params(PLACE), false)).toEqual({ ok: false, status: 502, error: 'The map services did not answer just now. Try again in a minute.' });
    expect(await useCase.load(params(PLACE), false)).toMatchObject({ ok: true });
  });

  it('turns anything else into a plain 500, logged, never sent', async () => {
    const { gateway, logger, useCase } = setup();
    gateway.failNext('build', new Error('ECONNRESET secret'));
    expect(await useCase.load(params(PLACE), false)).toEqual({ ok: false, status: 500, error: 'Something went wrong while loading the surroundings.' });
    expect(logger.of('error')[0].message).toBe('site data:');
  });
});
