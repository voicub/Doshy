import { inject, injectable } from 'inversify';
import { currentHome } from '@/core/services/home-assistant/ha-home.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { ValveHit } from '@/features/utilities/domain/utilities-graph.utils';
import {
  valveCall,
  type ShutoffAction,
  type ShutoffRequest,
} from '@/features/utilities/domain/utilities-shutoff.utils';
import type { IUtilityShutoffService } from '@/features/utilities/domain/utility-shutoff.service.interface';
import { useUtilitySafety } from '@/features/utilities/application/utility-safety-ui.store';
import { assertLive } from '@/features/replay/domain/replay-gate.utils';

const CHANGED = 'The plan or home changed. Review the pipe path again before operating a valve.';
const RELINKED = 'The valve link changed. Review it again before continuing.';

@injectable()
export class UtilityShutoffService implements IUtilityShutoffService {
  constructor(
    @inject(DEVICES_TYPES.StatesRepository) private readonly states: IHaStatesRepository,
  ) {}

  async operate(
    request: ShutoffRequest,
    reviewedPlan: Plan,
    action: ShutoffAction,
    valves: readonly ValveHit[],
    onOperated: (valve: ValveHit) => void,
  ): Promise<void> {
    try {
      for (const valve of valves) {
        assertLive();
        const active = useActivePlan.getState();
        if (
          useUtilitySafety.getState().request !== request ||
          currentHome() !== request.home ||
          active.id !== request.planId ||
          active.status !== 'ready' ||
          useStore.getState().plan !== reviewedPlan
        )
          throw new Error(CHANGED);
        const linked = reviewedPlan.items.find((i) => i.id === valve.itemId);
        const call =
          linked && linked.entity === valve.entity ? valveCall(linked.entity, action) : null;
        if (!call) throw new Error(RELINKED);
        await this.states.callService(call);
        // Keep each successful valve visible even if a later valve fails. Never guess its physical state.
        onOperated(valve);
      }
    } finally {
      if (currentHome() === request.home) void useStore.getState().refreshStates();
    }
  }
}
