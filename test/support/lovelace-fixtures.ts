import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// shared builders for the lovelace domain tests

export const ent = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity => ({ entity_id, state, attributes });
export const statesOf = (...list: HassEntity[]): HassStates => Object.fromEntries(list.map((e) => [e.entity_id, e]));
