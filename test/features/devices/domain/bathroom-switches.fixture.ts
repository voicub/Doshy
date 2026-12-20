// The owner's bathroom: one two gang wall switch that Home Assistant lists as two separate switches, "Fan" (left) and "Light" (right). The plan shows only the left one, drawn as a
// ceiling light. Shared by the tests of everything that counts, draws or switches "the lights". Not used by the app.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

export const FAN = 'switch.bathroom_switch_left';
export const LIGHT = 'switch.bathroom_switch_right';

export const st = (entity: string, state: string, name: string, extra = {}): HAState => ({
  entity_id: entity,
  state,
  attributes: { friendly_name: name, ...extra },
});

export const bathStates = (fan = 'on', light = 'off'): Record<string, HAState> => ({
  [FAN]: st(FAN, fan, 'Fan'),
  [LIGHT]: st(LIGHT, light, 'Light'),
});

/** A bathroom with the fan drawn as a ceiling light (the owner's plan) and, with `withLight`, the light switch on its own ceiling light. */
export function bathPlan(withLight = false): Plan {
  const items: Item[] = [
    makeItem({ id: 'fan', kind: 'ceiling_light', x: 1, y: 1, entity: FAN }),
    ...(withLight
      ? [makeItem({ id: 'light', kind: 'ceiling_light', x: 2.5, y: 1, entity: LIGHT })]
      : []),
  ];
  return makePlan({
    rooms: [makeRoom({ id: 'bath', name: 'Bathroom', x: 0, y: 0, w: 4, h: 3 })],
    items,
  });
}
