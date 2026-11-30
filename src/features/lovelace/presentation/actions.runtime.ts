import type { PlannedAction } from '@/features/lovelace/domain/lovelace-actions.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';

// Runs an action plan the way Home Assistant's own cards do: more-info through the `hass-more-info` event, services through `hass.callService`, navigation through the history API
// and the `location-changed` event, urls in a new tab (never `javascript:`: the plan is already checked). A confirmation asks first.

const fire = (host: HTMLElement, type: string, detail: unknown): void => {
  host.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
};

export async function runAction(host: HTMLElement, hass: Hass | undefined, planned: PlannedAction): Promise<void> {
  const { plan, confirm } = planned;
  if (plan.kind === 'none') return;
  if (confirm && !window.confirm(confirm)) return;
  switch (plan.kind) {
    case 'more-info':
      fire(host, 'hass-more-info', { entityId: plan.entity });
      return;
    case 'service':
      await hass?.callService(plan.domain, plan.service, plan.data, plan.target);
      return;
    case 'navigate':
      history.pushState(null, '', plan.path);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
      return;
    case 'url':
      window.open(plan.url, '_blank', 'noopener,noreferrer');
      return;
  }
}

/** A short buzz on touch devices, where the browser has one. */
export const haptic = (ms = 12): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // some browsers refuse without a user gesture: a missing buzz is fine
  }
};
