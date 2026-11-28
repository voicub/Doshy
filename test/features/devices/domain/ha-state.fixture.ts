import type { HAState } from '@/features/devices/domain/ha-state.model';

/** A Home Assistant entity; `overrides` replace whole fields (attributes are merged over `{}`). */
export function makeHaState(
  entityId = 'light.kitchen',
  state = 'on',
  attributes: HAState['attributes'] = {},
  overrides: Partial<Omit<HAState, 'attributes'>> = {},
): HAState {
  return { entity_id: entityId, state, attributes, ...overrides };
}
