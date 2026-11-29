import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  HistoryResult,
  IHistoryRepository,
} from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';
import { bindFake } from '@test/core/di/container.fake';
import { FakeBase } from '@test/support/fake-base';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

class FakeHistoryRepository
  extends FakeBase<keyof IHistoryRepository>
  implements IHistoryRepository
{
  result: HistoryResult = { from: 0, to: 0, series: {} };

  async fetchHistory(
    entities: string[],
    hours: number,
    opts?: { points?: number; attrs?: string[]; signal?: AbortSignal },
  ): Promise<HistoryResult> {
    await this.enter('fetchHistory', [entities, hours, opts]);
    return this.result;
  }
}

describe('loadPressureSamples', () => {
  let history: FakeHistoryRepository;
  beforeEach(() => {
    history = bindFake<FakeHistoryRepository>(
      LIVE_TYPES.HistoryRepository,
      new FakeHistoryRepository(),
    );
  });

  it('asks the history of a sensor as it is and turns its series into hPa samples', async () => {
    const { loadPressureSamples } =
      await import('@/features/appliances/application/pressure-history.service');
    history.result = {
      from: 0,
      to: 0,
      series: { 'sensor.baro': { kind: 'num', t: [1, 2], v: [29.92, 29.9] } },
    };
    const samples = await loadPressureSamples('sensor.baro', 'inHg', 5, 100);
    expect(history.callsTo('fetchHistory')[0].args).toEqual([
      ['sensor.baro'],
      5,
      { points: 100, attrs: undefined, signal: undefined },
    ]);
    expect(samples).toHaveLength(2);
    expect(samples[0].hpa).toBeCloseTo(1013.2, 0);
  });

  it('asks a weather entity for its pressure attribute', async () => {
    const { loadPressureSamples } =
      await import('@/features/appliances/application/pressure-history.service');
    history.result = {
      from: 0,
      to: 0,
      series: {
        'weather.home|pressure': {
          kind: 'state',
          changes: [
            { t: 1, s: '1010' },
            { t: 2, s: 'unknown' },
          ],
        },
      },
    };
    const ctl = new AbortController();
    const samples = await loadPressureSamples('weather.home', undefined, 24, 288, ctl.signal);
    expect(history.callsTo('fetchHistory')[0].args[2]).toEqual({
      points: 288,
      attrs: ['pressure'],
      signal: ctl.signal,
    });
    expect(samples).toEqual([{ t: 1, hpa: 1010 }]);
  });

  it('rejects with the server message when the history cannot be read', async () => {
    const { loadPressureSamples } =
      await import('@/features/appliances/application/pressure-history.service');
    history.failNext('fetchHistory', new Error('history down'));
    await expect(loadPressureSamples('sensor.baro', 'hPa', 5, 100)).rejects.toThrow('history down');
  });
});
