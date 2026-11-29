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

const STATE_ID = 'sensor.washer_state';
const PRESS = { domain: 'button', service: 'press', entity_id: 'button.washer_pause' };

describe('washCall', () => {
  let actions: FakeDeviceActionsService;
  beforeEach(() => {
    actions = bindFake<FakeDeviceActionsService>(
      DEVICES_TYPES.ActionsService,
      new FakeDeviceActionsService(),
    );
    useStore.setState({ states: { [STATE_ID]: makeHaState(STATE_ID, 'running') } });
  });

  it('sends the command and answers null when it went through', async () => {
    const { washCall } = await import('@/features/appliances/application/wash-call.service');
    expect(await washCall(PRESS, 'pause it')).toBeNull();
    expect(actions.callsTo('runService').map((c) => c.args[0])).toEqual([PRESS]);
  });

  it('shows the new state right away, and keeps it when Home Assistant accepts', async () => {
    const { washCall } = await import('@/features/appliances/application/wash-call.service');
    await washCall(PRESS, 'pause it', { [STATE_ID]: 'paused' });
    expect(actions.callsTo('patchState').map((c) => c.args)).toEqual([[STATE_ID, {}, 'paused']]);
  });

  it('puts every optimistic entity back and says why when Home Assistant refuses', async () => {
    const { washCall } = await import('@/features/appliances/application/wash-call.service');
    actions.failNext('runService', 'Home Assistant said no');
    const error = await washCall(PRESS, 'pause it', {
      [STATE_ID]: 'paused',
      'sensor.not_known': 'x',
    });
    expect(error).toBe('Could not pause it: Home Assistant said no');
    expect(useStore.getState().states[STATE_ID].state).toBe('running');
    expect(useStore.getState().states['sensor.not_known']).toBeUndefined();
  });
});
