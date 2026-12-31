import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { IMobileDashboardsClient } from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makeMobileDashboard } from '@test/features/mobile/domain/mobile-dashboard.fixture';
import {
  deferred,
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

async function load() {
  vi.resetModules();
  const { FakeMobileDashboardsClient } =
    await import('@test/features/mobile/domain/mobile-dashboards.http.repository.fake');
  const client = new FakeMobileDashboardsClient([
    makeMobileDashboard({ id: 1, name: 'Home', sort: 1 }),
  ]);
  bindFake<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient, client);
  return { client, ...(await import('@/features/mobile/application/mobile-dashboards.store')) };
}

describe('mobile dashboards store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    fakes = installBrowserFakes();
  });
  afterEach(() => {
    fakes.restore();
    resetFakes();
  });

  it('opens its page listeners on init and releases them and the list on destroy', async () => {
    const { useMobile } = await load();
    const { actions } = useMobile.getState();
    await expectInitDestroyCycle({
      fakes,
      init: () => actions.init(),
      destroy: () => actions.destroy(),
      large: () => (useMobile.getState().list ?? []).length,
    });
  });

  it('ignores a list that arrives after destroy', async () => {
    const { client, useMobile } = await load();
    const { actions } = useMobile.getState();
    const held = deferred();
    vi.spyOn(client, 'list').mockImplementation(async () => {
      await held.promise;
      return [{ id: 1 }] as never;
    });
    await expectLateAnswerIgnored({
      fakes,
      init: () => actions.init(),
      destroy: () => actions.destroy(),
      answer: () => held.resolve(),
      large: () => (useMobile.getState().list ?? []).length,
    });
  });

  it('shares one owner between several retainers', async () => {
    const { useMobile, retainMobileDashboards } = await load();
    const a = retainMobileDashboards();
    const b = retainMobileDashboards();
    await vi.advanceTimersByTimeAsync(0);
    a();
    if (fakes.resources().listeners === 0) throw new Error('the second retainer keeps it alive');
    b();
    if (fakes.resources().listeners !== 0) throw new Error('the last release ends it');
    if (useMobile.getState().list !== null) throw new Error('the list is released');
  });
  it('keeps the draft until the save on its way is settled, then releases it', async () => {
    const { client, useMobile, retainMobileDashboards } = await load();
    const release = retainMobileDashboards();
    await vi.advanceTimersByTimeAsync(0);
    await useMobile.getState().actions.open(1);
    useMobile.getState().actions.edit({ name: 'Renamed' });
    const settle = client.holdNext('save');
    release(); // flushes the edit: the save is held
    await vi.advanceTimersByTimeAsync(0);
    if (useMobile.getState().current === null) throw new Error('the draft must wait for its save');
    settle();
    await vi.advanceTimersByTimeAsync(0);
    if (useMobile.getState().current !== null) throw new Error('the draft is released after it');
    if (client.stored[0].name !== 'Renamed') throw new Error('the edit reached the server');
  });

  it('does not release the draft of an owner that came back while the save was on its way', async () => {
    const { client, useMobile, retainMobileDashboards } = await load();
    const first = retainMobileDashboards();
    await vi.advanceTimersByTimeAsync(0);
    await useMobile.getState().actions.open(1);
    useMobile.getState().actions.edit({ name: 'Renamed' });
    const settle = client.holdNext('save');
    first();
    const again = retainMobileDashboards();
    settle();
    await vi.advanceTimersByTimeAsync(0);
    if (fakes.resources().listeners === 0) throw new Error('the new owner keeps its listeners');
    again();
  });
});
