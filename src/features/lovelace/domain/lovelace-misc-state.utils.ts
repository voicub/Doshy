import {
  attrText,
  domainOf,
  numberOf,
  unitOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// Reading problems and open things out of Home Assistant states, for the ticker, the hero and the clock: unavailable entities, low batteries, doors and windows that are open
// and for how long. Pure, defensive: a missing entity or a text instead of a number never throws.

/** Binary sensors with these device classes are things that can be left open. */
export const OPENING_CLASSES: readonly string[] = [
  'door',
  'window',
  'garage_door',
  'opening',
  'garage',
];
const COVER_OPENINGS: readonly string[] = ['door', 'window', 'garage', 'gate'];

export const isUnavailable = (st?: HassEntity): boolean => !!st && st.state === 'unavailable';

/** The battery percentage of an entity: its `battery_level` attribute, else the state of a battery sensor in %. Null when it has none. */
export function batteryLevel(st?: HassEntity): number | null {
  if (!st) return null;
  const attr = numberOf(st, 'battery_level') ?? numberOf(st, 'battery');
  if (attr !== null) return attr;
  if (attrText(st, 'device_class') === 'battery' && (unitOf(st) === '%' || unitOf(st) === ''))
    return numberOf(st);
  return null;
}

/** Can this entity be left open (a door, window or garage binary sensor, or such a cover)? */
export function isOpeningEntity(st?: HassEntity): boolean {
  if (!st) return false;
  const cls = attrText(st, 'device_class') ?? '';
  const domain = domainOf(st.entity_id);
  if (domain === 'binary_sensor') return OPENING_CLASSES.includes(cls);
  if (domain === 'cover') return COVER_OPENINGS.includes(cls);
  return false;
}

/** Is it open right now? */
export function isOpen(st?: HassEntity): boolean {
  if (!st || !isOpeningEntity(st)) return false;
  return domainOf(st.entity_id) === 'cover'
    ? st.state === 'open' || st.state === 'opening'
    : st.state === 'on';
}

/** How long (ms) the entity has been in its present state, or null when Home Assistant gave no usable time. */
export function stateAgeMs(st: HassEntity | undefined, now: number): number | null {
  const t = Date.parse(st?.last_changed ?? '');
  return Number.isFinite(t) ? Math.max(0, now - t) : null;
}

/** The time (ms) the entity changed to its present state, or undefined. */
export const changedAt = (st?: HassEntity): number | undefined => {
  const t = Date.parse(st?.last_changed ?? '');
  return Number.isFinite(t) ? t : undefined;
};

/** Entities of the states map in a domain (and optionally only the listed ones), in id order. */
export function entitiesOfDomain(
  states: HassStates,
  domain: string,
  only?: readonly string[],
): HassEntity[] {
  const ids = only?.length
    ? only
    : Object.keys(states)
        .filter((id) => id.startsWith(`${domain}.`))
        .sort();
  return ids.flatMap((id) => (states[id] ? [states[id]] : []));
}
