import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeEventsRepository } from '@test/features/time-machine/domain/events.repository.fake';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NOW = Date.UTC(2026, 5, 10, 12, 0, 30);
const REQ = { entities: ['light.a'], from: NOW - 3_600_000, to: NOW };

let fakes: BrowserFakes;
let repo: FakeEventsRepository;
// Dynamic import: the cache is module state, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  repo = bindFake(TIME_MACHINE_TYPES.EventsRepository, new FakeEventsRepository());
  return import('@/features/time-machine/application/events.service');
}

beforeEach(() => {
  fakes = installBrowserFakes();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

describe('event feed cache lifecycle', () => {
  it('forgets every cached answer when the last feed is released, and a repeat asks again', async () => {
    const { loadEvents, retainEventsCache } = await load();
    const first = retainEventsCache();
    const second = retainEventsCache();
    await loadEvents(REQ);
    await loadEvents(REQ);
    expect(repo.callsTo('load')).toHaveLength(1);
    first();
    await loadEvents(REQ);
    expect(repo.callsTo('load')).toHaveLength(1);
    second();
    await loadEvents(REQ);
    expect(repo.callsTo('load')).toHaveLength(2);
    expect(fakes.resources()).toEqual({ timers: 0, listeners: 0, observers: 0, objectUrls: 0 });
  });
});
