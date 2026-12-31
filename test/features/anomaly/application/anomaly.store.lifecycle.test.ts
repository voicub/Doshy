import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeAnomalyScanUseCase } from '@test/features/anomaly/data/anomaly-scan.usecase.fake';
import { series, state, statesOf, wire } from '@test/features/anomaly/domain/anomaly.utils.fixture';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';
import type { IAnomalyScanUseCase } from '@/features/anomaly/domain/anomaly-scan.usecase.interface';
import type { Anomaly } from '@/features/anomaly/domain/anomaly.model';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const KITCHEN = 'sensor.kitchen_temp';
const plan = makePlan({ rooms: [makeRoom({ id: 'r1', name: 'Kitchen', tempEntity: KITCHEN })] });
const found: Anomaly = {
  id: 'level:sensor.kitchen_temp',
  rule: 'level',
  entity: KITCHEN,
  name: 'Kitchen',
  severity: 'warning',
  title: 'Warm',
  message: 'Warmer than normal',
  hints: [],
  since: 1,
  teachable: true,
  ratio: 2,
};

let fakes: BrowserFakes;

// Dynamic imports: the store resolves its scanner at import time, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
      bind: () => undefined,
    }),
  }));
  const { create } = await import('zustand');
  const plans = create(() => ({
    plan,
    states: statesOf(
      state(KITCHEN, '21', { device_class: 'temperature', unit_of_measurement: 'C' }),
    ),
  }));
  vi.doMock('@/features/plans/application/plans.store', () => ({ useStore: plans }));
  vi.doMock('@/features/plans/application/active-plan.store', () => ({
    useActivePlan: create(() => ({ id: 'p1' })),
  }));
  const scanner = bindFake<IAnomalyScanUseCase>(
    ANOMALY_TYPES.ScanUseCase,
    new FakeAnomalyScanUseCase({ raw: [found], wire: wire({ [KITCHEN]: series(() => 20) }) }),
  ) as FakeAnomalyScanUseCase;
  return { scanner, ...(await import('@/features/anomaly/application/anomaly.store')) };
}

const large = (s: { raw: unknown[]; wire: unknown }) => s.raw.length + (s.wire ? 1 : 0);

beforeEach(() => {
  fakes = installBrowserFakes();
});
afterEach(() => {
  fakes.restore();
  resetFakes();
  vi.doUnmock('@/core/services/db/db-storage.utils');
});

describe('anomaly store lifecycle', () => {
  it('the watch ticks and scans, destroy stops it and releases the findings, init, destroy, init keeps one watch', async () => {
    const { useAnomaly, startAnomalyWatch, destroyAnomaly } = await load();
    let stop = () => {};
    await expectInitDestroyCycle({
      fakes,
      init: async () => {
        stop = startAnomalyWatch();
        await useAnomaly.getState().scan(true);
      },
      destroy: () => {
        stop();
        destroyAnomaly();
      },
      large: () => large(useAnomaly.getState()),
    });
  });

  it('a scan that finishes after destroy writes nothing', async () => {
    const { scanner, useAnomaly, destroyAnomaly } = await load();
    let release = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        release = scanner.holdNext('scan');
        return useAnomaly.getState().scan(true);
      },
      destroy: destroyAnomaly,
      answer: () => release(),
      large: () => large(useAnomaly.getState()),
    });
  });
});
