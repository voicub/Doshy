import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import type { ServiceData } from '@/features/devices/domain/service-actions.utils';
import { useStore } from '@/features/plans/application/plans.store';

const actions = () => getInjection<IDeviceActionsService>(DEVICES_TYPES.ActionsService);

/**
 * One cover command from a tap in the curtain card. `position` is shown right away (and rolled back when Home Assistant refuses); resolves to a plain error
 * sentence, or null when it went through. Nothing is sent unless a tap calls this.
 */
export async function coverCall(
  entity: string,
  service: string,
  what: string,
  data?: ServiceData,
  position?: number,
): Promise<string | null> {
  const before = useStore.getState().states[entity];
  if (position !== undefined && before)
    actions().patchState(
      entity,
      typeof before.attributes.current_position === 'number' ? { current_position: position } : {},
      position <= 0 ? 'closed' : 'open',
    );
  const err = await actions().runService({ domain: 'cover', service, entity_id: entity, data });
  if (!err) return null;
  if (before) useStore.setState((s) => ({ states: { ...s.states, [entity]: before } }));
  return `Could not ${what}: ${err}`;
}
