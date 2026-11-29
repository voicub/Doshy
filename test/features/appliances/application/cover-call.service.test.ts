import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { useStore } from '@/features/plans/application/plans.store';
import { bindFake } from '@test/core/di/container.fake';
import { FakeDeviceActionsService } from '@test/features/devices/application/device-actions.service.fake';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const COVER = 'cover.blind';

describe('coverCall', () => {
  let actions: FakeDeviceActionsService;
  beforeEach(() => {
    actions = bindFake<FakeDeviceActionsService>(
      DEVICES_TYPES.ActionsService,
      new FakeDeviceActionsService(),
    );
    useStore.setState({
      states: { [COVER]: makeHaState(COVER, 'open', { current_position: 100 }) },
    });
  });

  it('sends the cover service for the entity and answers null when it went through', async () => {
    const { coverCall } = await import('@/features/appliances/application/cover-call.service');
    expect(await coverCall(COVER, 'stop_cover', 'stop the blind')).toBeNull();
    expect(actions.callsTo('runService').map((c) => c.args[0])).toEqual([
      { domain: 'cover', service: 'stop_cover', entity_id: COVER, data: undefined },
    ]);
    expect(actions.callsTo('patchState')).toHaveLength(0);
  });

  it('shows a position right away: the position when the cover reports one, closed at 0 and open above', async () => {
    const { coverCall } = await import('@/features/appliances/application/cover-call.service');
    await coverCall(COVER, 'close_cover', 'close the blind', undefined, 0);
    await coverCall(COVER, 'set_cover_position', 'move the blind', { position: 40 }, 40);
    expect(actions.callsTo('patchState').map((c) => c.args)).toEqual([
      [COVER, { current_position: 0 }, 'closed'],
      [COVER, { current_position: 40 }, 'open'],
    ]);
  });

  it('shows only the state for a cover that reports no position', async () => {
    const { coverCall } = await import('@/features/appliances/application/cover-call.service');
    useStore.setState({ states: { [COVER]: makeHaState(COVER, 'open') } });
    await coverCall(COVER, 'close_cover', 'close the blind', undefined, 0);
    expect(actions.callsTo('patchState').map((c) => c.args)).toEqual([[COVER, {}, 'closed']]);
  });

  it('puts the cover back and says why when Home Assistant refuses', async () => {
    const { coverCall } = await import('@/features/appliances/application/cover-call.service');
    const before = useStore.getState().states[COVER];
    actions.failNext('runService', 'Home Assistant said no');
    expect(await coverCall(COVER, 'close_cover', 'close the blind', undefined, 0)).toBe(
      'Could not close the blind: Home Assistant said no',
    );
    expect(useStore.getState().states[COVER]).toEqual(before);
  });
});
