// A desk linked to a Home Assistant entity: what the entity says about the desktop height (metres), and the service call that asks it for another height.
// Three kinds of entity: a cover (position 0 to 100 mapped over the desk's own range), a number or input_number (a height in m, cm, mm or inches), and a
// sensor (the same readings, read only). Pure: the call is only built here, sent by src/features/standing-desk/application/desk-command.service.ts.
import { domainOf, type HAState, type ServiceCall } from '@/features/devices/domain/ha-state.model';
import { clampHeight, snapHeight, type DeskRange } from './desk-height.utils';

const METRES_PER: Record<string, number> = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, '"': 0.0254 };
const UNAVAILABLE = ['unavailable', 'unknown', ''];

/** Domains that can be told to move: the rest (a sensor) only reports. */
export const DESK_CONTROLLABLE = ['cover', 'number', 'input_number'];

export const isDeskControllable = (entity: string | undefined) =>
  !!entity && DESK_CONTROLLABLE.includes(domainOf(entity));

/**
 * Metres per unit of a height reading. A unit the entity states wins; without one the size of the number says what it is: up to 3 is metres, up to 300
 * centimetres, anything more millimetres (no desk is 3 m tall, and none is 30 cm).
 */
function metresPer(unit: string | undefined, value: number): number {
  const known = unit ? METRES_PER[unit.trim().toLowerCase()] : undefined;
  if (known) return known;
  return value <= 3 ? 1 : value <= 300 ? 0.01 : 0.001;
}

const isPercent = (unit: string | undefined) => unit?.trim() === '%';

/** The desktop height (m, inside `r`) a linked entity reports, or null when it reports nothing usable (unavailable, not a number, a cover that only says open or closed). */
export function entityHeight(st: HAState | undefined, r: DeskRange): number | null {
  if (!st || UNAVAILABLE.includes(st.state)) return null;
  const domain = domainOf(st.entity_id);
  if (domain === 'cover') {
    const pos = st.attributes.current_position;
    return typeof pos === 'number' ? fromPercent(r, pos) : null;
  }
  const v = Number(st.state);
  if (!Number.isFinite(v)) return null;
  const unit = st.attributes.unit_of_measurement;
  return isPercent(unit) ? fromPercent(r, v) : snapHeight(clampHeight(r, v * metresPer(unit, v)));
}

const fromPercent = (r: DeskRange, pct: number) =>
  snapHeight(r.lo + (Math.min(100, Math.max(0, pct)) / 100) * (r.hi - r.lo));

/**
 * The service call that moves the real desk to height `h`, or null when the entity cannot be told to (a sensor, or an entity that is not there). A cover gets a
 * position, a number its value in its own unit.
 */
export function deskServiceCall(
  entity: string,
  st: HAState | undefined,
  r: DeskRange,
  h: number,
): ServiceCall | null {
  const height = clampHeight(r, h);
  const domain = domainOf(entity);
  if (domain === 'cover')
    return {
      domain,
      service: 'set_cover_position',
      entity_id: entity,
      data: { position: Math.round(((height - r.lo) / (r.hi - r.lo)) * 100) },
    };
  if (domain !== 'number' && domain !== 'input_number') return null;
  if (!st || UNAVAILABLE.includes(st.state)) return null;
  const unit = st.attributes.unit_of_measurement;
  const now = Number(st.state);
  const per = isPercent(unit) ? null : metresPer(unit, Number.isFinite(now) ? now : 0);
  const value = per === null ? ((height - r.lo) / (r.hi - r.lo)) * 100 : height / per;
  return {
    domain,
    service: 'set_value',
    entity_id: entity,
    data: { value: Math.round(value * 1000) / 1000 },
  };
}
