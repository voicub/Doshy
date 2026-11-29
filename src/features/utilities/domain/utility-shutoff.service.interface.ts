import type { Plan } from '@/features/plans/domain/plan.model';
import type { ValveHit } from './utilities-graph.utils';
import type { ShutoffAction, ShutoffRequest } from './utilities-shutoff.utils';

/**
 * The one place a drawn valve is operated. Only the dialog's explicit confirm calls it; nothing else in the app sends a valve
 * command. Every call goes through the validated service route (valve.close_valve, valve.open_valve, switch.turn_off, switch.turn_on).
 */
export interface IUtilityShutoffService {
  /**
   * Operates the valves one by one. Before each one it refuses (rejects with a plain sentence) when a history replay shows, the
   * request is no longer the open one, the home or plan on screen changed, the plan is no longer the reviewed one, or the valve link
   * changed. `onOperated` runs after each valve whose call succeeded, so a later failure still leaves the earlier ones visible.
   * The entity states are read again afterwards, success or not: a command is not proof that the valve moved.
   */
  operate(
    request: ShutoffRequest,
    reviewedPlan: Plan,
    action: ShutoffAction,
    valves: readonly ValveHit[],
    onOperated: (valve: ValveHit) => void,
  ): Promise<void>;
}
