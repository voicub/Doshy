import type { DoshyAutomation } from '@/features/automations/domain/automation.model';
import type { Recipe } from '@/features/automations/domain/automations.utils';

/** The raw state Home Assistant gives for an automation entity (the `id` attribute is what Doshy matches on). */
export function makeAutomationState(
  id: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    entity_id: `automation.${id.replace(/^doshy_/, 'doshy_x_')}`,
    state: 'on',
    attributes: { id, friendly_name: `Doshy: ${id}`, last_triggered: '2026-01-02T03:04:05+00:00' },
    ...over,
  };
}

export function makeDoshyAutomation(over: Partial<DoshyAutomation> = {}): DoshyAutomation {
  return {
    id: 'doshy_a',
    entity: 'automation.doshy_x_a',
    name: 'Doshy: doshy_a',
    summary: 'Tell me when Kitchen window opens',
    enabled: true,
    lastTriggered: null,
    ...over,
  };
}

/** The "tell me when it opens" recipe for the kitchen window of `WORLD_ENTITIES` and a phone. */
export const KITCHEN_WINDOW_RECIPE: Recipe = {
  type: 'notify-open',
  entity: 'binary_sensor.kitchen_window',
  notify: 'notify.mobile_app_phone',
};

export const WORLD_ENTITIES: Record<string, unknown>[] = [
  {
    entity_id: 'binary_sensor.kitchen_window',
    state: 'off',
    attributes: { device_class: 'window', friendly_name: 'Kitchen window' },
  },
  {
    entity_id: 'light.kitchen_ceiling',
    state: 'on',
    attributes: { friendly_name: 'Kitchen ceiling' },
  },
];
