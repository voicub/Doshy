import { inject, injectable } from 'inversify';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { HAState, ServiceCall } from '@/features/devices/domain/ha-state.model';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { useStore } from '@/features/plans/application/plans.store';

const REFRESH_AFTER_MS = 600;

@injectable()
export class DeviceActionsService implements IDeviceActionsService {
  constructor(
    @inject(DEVICES_TYPES.StatesRepository) private readonly states: IHaStatesRepository,
  ) {}

  patchState(entityId: string, attributes: Partial<HAState['attributes']>, state?: string): void {
    useStore.setState((s) => {
      const cur = s.states[entityId];
      if (!cur) return s;
      return {
        states: {
          ...s.states,
          [entityId]: {
            ...cur,
            state: state ?? cur.state,
            attributes: { ...cur.attributes, ...attributes },
          },
        },
      };
    });
  }

  /** Null when it worked, else a plain sentence for the card (never the raw runtime text). */
  async runService(call: ServiceCall): Promise<string | null> {
    try {
      await this.states.callService(call);
      setTimeout(() => void useStore.getState().refreshStates(), REFRESH_AFTER_MS);
      return null;
    } catch (e) {
      return plainError(errorMessage(e), 'Home Assistant could not do that.');
    }
  }
}
