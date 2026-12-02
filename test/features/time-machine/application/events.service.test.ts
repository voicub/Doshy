import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeEventsRepository } from '@test/features/time-machine/domain/events.repository.fake';
import { MAX_EVENT_ENTITIES } from '@/features/time-machine/domain/events.model';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NOW = Date.UTC(2026, 5, 10, 12, 0, 30);
const MIN = 60_000;
const FROM = NOW - 24 * 3_600_000;

let repo: FakeEventsRepository;
async function load() {
  vi.resetModules(); // a fresh cache per test
  repo = bindFake(TIME_MACHINE_TYPES.EventsRepository, new FakeEventsRepository());
  return import('@/features/time-machine/application/events.service');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  resetFakes();
});

describe('loadEvents', () => {
  it('asks the sorted, de-duplicated ids over the window cut to the minute (the start down, the end up)', async () => {
    const { loadEvents } = await load();
    const out = await loadEvents({
      entities: ['light.b', 'light.a', 'light.b'],
      from: FROM,
      to: NOW,
    });
    expect(repo.callsTo('load')[0].args[0]).toEqual({
      entities: ['light.a', 'light.b'],
      from: Math.floor(FROM / MIN) * MIN,
      to: Math.ceil(NOW / MIN) * MIN,
    });
    expect(out.entries.map((e) => e.entity)).toEqual(['light.a', 'light.b']);
  });

  it('answers a repeat (any order, seconds apart) from the cache for 60 s, then asks again', async () => {
    const { loadEvents } = await load();
    const first = await loadEvents({ entities: ['light.a', 'light.b'], from: FROM, to: NOW });
    expect(
      await loadEvents({ entities: ['light.b', 'light.a'], from: FROM + 5000, to: NOW + 5000 }),
    ).toBe(first);
    vi.setSystemTime(NOW + 59_000);
    await loadEvents({ entities: ['light.a', 'light.b'], from: FROM, to: NOW });
    expect(repo.callsTo('load')).toHaveLength(1);
    vi.setSystemTime(NOW + 61_000);
    await loadEvents({ entities: ['light.a', 'light.b'], from: FROM, to: NOW });
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it('shares one request between callers that ask together', async () => {
    const { loadEvents } = await load();
    const release = repo.holdNext('load');
    const a = loadEvents({ entities: ['light.a'], from: FROM, to: NOW });
    const b = loadEvents({ entities: ['light.a'], from: FROM, to: NOW });
    release();
    expect(await a).toBe(await b);
    expect(repo.callsTo('load')).toHaveLength(1);
  });

  it('keeps 16 answers at most', async () => {
    const { loadEvents } = await load();
    for (let i = 0; i < 17; i++)
      await loadEvents({ entities: [`light.l${i}`], from: FROM, to: NOW });
    await loadEvents({ entities: ['light.l0'], from: FROM, to: NOW });
    await loadEvents({ entities: ['light.l16'], from: FROM, to: NOW });
    expect(repo.callsTo('load')).toHaveLength(18);
  });

  it('splits more than 40 entities into several requests, merges the lines oldest first and keeps the truncated flag', async () => {
    const { loadEvents } = await load();
    const ids = Array.from(
      { length: MAX_EVENT_ENTITIES + 3 },
      (_, i) => `light.l${String(i).padStart(2, '0')}`,
    );
    const out = await loadEvents({ entities: ids, from: FROM, to: NOW });
    expect(
      repo.callsTo('load').map((c) => (c.args[0] as { entities: string[] }).entities.length),
    ).toEqual([MAX_EVENT_ENTITIES, 3]);
    expect(out.entries).toHaveLength(ids.length);
    expect(out.entries.map((e) => e.t)).toEqual(
      [...out.entries.map((e) => e.t)].sort((a, b) => a - b),
    );
    expect(out).toMatchObject({ from: FROM, to: NOW, truncated: false });
  });

  it('is truncated when one part was', async () => {
    const ids = Array.from(
      { length: MAX_EVENT_ENTITIES + 1 },
      (_, i) => `light.l${String(i).padStart(2, '0')}`,
    );
    vi.resetModules();
    repo = bindFake(
      TIME_MACHINE_TYPES.EventsRepository,
      new FakeEventsRepository((req) => ({
        from: req.from,
        to: req.to,
        entries: [],
        truncated: req.entities.length === 1,
      })),
    );
    const again = await import('@/features/time-machine/application/events.service');
    expect((await again.loadEvents({ entities: ids, from: FROM, to: NOW })).truncated).toBe(true);
  });

  it('does not keep a failure', async () => {
    const { loadEvents } = await load();
    repo.failNext('load', new Error('Home Assistant did not answer in time'));
    await expect(loadEvents({ entities: ['light.a'], from: FROM, to: NOW })).rejects.toThrow(
      'did not answer in time',
    );
    await expect(loadEvents({ entities: ['light.a'], from: FROM, to: NOW })).resolves.toMatchObject(
      { truncated: false },
    );
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it("stops this caller's wait on abort without cancelling the shared request", async () => {
    const { loadEvents } = await load();
    const release = repo.holdNext('load');
    const ctl = new AbortController();
    const req = { entities: ['light.a'], from: FROM, to: NOW };
    const aborted = loadEvents(req, ctl.signal);
    const other = loadEvents(req);
    ctl.abort();
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    release();
    await expect(other).resolves.toMatchObject({ truncated: false });
    expect(repo.callsTo('load')).toHaveLength(1);
    expect(repo.callsTo('load')[0].args[1]).toBeUndefined();
  });

  it('forgets everything on clearEventsCache', async () => {
    const { loadEvents, clearEventsCache } = await load();
    const req = { entities: ['light.a'], from: FROM, to: NOW };
    await loadEvents(req);
    clearEventsCache();
    await loadEvents(req);
    expect(repo.callsTo('load')).toHaveLength(2);
  });
});
