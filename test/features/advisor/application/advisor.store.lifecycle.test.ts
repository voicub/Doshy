import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { STAMP } from '@test/features/advisor/domain/advisor-data.fixture';
import { PLAN, STATES } from '@test/features/scenes/domain/scene.fixture';
import type { IAdvisorRepository } from '@/features/advisor/domain/advisor.repository.interface';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ plan: PLAN, states: STATES }) },
}));
vi.mock('@/features/site/application/site.store', () => ({
  useSiteState: { getState: () => ({ data: undefined }) },
}));
vi.mock('@/features/appliances/application/use-pressure', () => ({
  usePressure: { getState: () => ({ tendency: undefined }) },
}));
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  onHomeChange: () => () => undefined,
}));

let fakes: BrowserFakes;

// Dynamic imports: the store resolves its repository at import time, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  const { FakeAdvisorRepository } =
    await import('@test/features/advisor/domain/advisor.repository.fake');
  const repo = bindFake<IAdvisorRepository>(
    ADVISOR_TYPES.Repository,
    new FakeAdvisorRepository(),
  ) as InstanceType<typeof FakeAdvisorRepository>;
  return { repo, ...(await import('@/features/advisor/application/advisor.store')) };
}

beforeEach(() => {
  fakes = installBrowserFakes();
  vi.setSystemTime(STAMP);
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

describe('advisor store lifecycle', () => {
  it('destroy releases the advice, a second refresh works, overlapped refreshes keep one result', async () => {
    const { useAdvisor, destroyAdvisor } = await load();
    await expectInitDestroyCycle({
      fakes,
      opens: false,
      init: () => useAdvisor.getState().refresh(),
      destroy: destroyAdvisor,
      large: () => (useAdvisor.getState().result ? 1 : 0),
    });
  });

  it('advice that arrives after destroy is dropped and the store is not left busy', async () => {
    const { repo, useAdvisor, destroyAdvisor } = await load();
    let release = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        release = repo.holdNext('loadData');
        return useAdvisor.getState().refresh();
      },
      destroy: destroyAdvisor,
      answer: () => release(),
      large: () => (useAdvisor.getState().result ? 1 : 0) + (useAdvisor.getState().busy ? 1 : 0),
    });
  });
});
