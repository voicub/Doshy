import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeSeriesRepository } from '@test/features/time-machine/domain/series.repository.fake';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NOW = Date.UTC(2026, 5, 10, 12, 0, 30);
const REQ = { entities: ['sensor.a'], from: NOW - 3_600_000, to: NOW };

let fakes: BrowserFakes;
let repo: FakeSeriesRepository;
// Dynamic import: the cache is module state, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  repo = bindFake(TIME_MACHINE_TYPES.SeriesRepository, new FakeSeriesRepository());
  return import('@/features/time-machine/application/history-series.service');
}

beforeEach(() => {
  fakes = installBrowserFakes();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

describe('history series cache lifecycle', () => {
  it('forgets every cached answer when the last reader is released, and a repeat asks again', async () => {
    const { loadSeries, retainSeriesCache } = await load();
    const first = retainSeriesCache();
    const second = retainSeriesCache();
    await loadSeries(REQ);
    await loadSeries(REQ);
    expect(repo.callsTo('load')).toHaveLength(1);
    first();
    await loadSeries(REQ);
    expect(repo.callsTo('load')).toHaveLength(1); // one reader is left: the answers stay
    second();
    second(); // releasing twice is harmless
    await loadSeries(REQ);
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it('opens no timer or listener and survives init, destroy, init', async () => {
    const { retainSeriesCache } = await load();
    let release = () => {};
    await expectInitDestroyCycle({
      fakes,
      opens: false,
      init: () => {
        release();
        release = retainSeriesCache();
      },
      destroy: () => release(),
    });
  });
});
