import { planAction } from '@/features/lovelace/domain/lovelace-actions.utils';
import type { ActionConfig } from '@/features/lovelace/domain/lovelace-config.model';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { haptic, runAction } from '@/features/lovelace/presentation/actions.runtime';

/** Run the tap or hold action a row of the config carries (it beats the element and card level ones). A hold buzzes. */
export function runRowAction(
  host: HTMLElement,
  hass: Hass | undefined,
  action: ActionConfig,
  entity: string,
  hold: boolean,
): void {
  const planned = planAction(action, undefined, entity, hass?.states[entity]);
  if (planned.plan.kind === 'none') return;
  if (hold) haptic();
  void runAction(host, hass, planned).catch((e: unknown) =>
    console.error('doshy: action failed', e),
  );
}
