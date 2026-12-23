// Reading one Home Assistant state as a number: watts, degrees Celsius, minutes, megabits per second, and a calm text for a span. Pure: a missing, unavailable or unknown
// state is `undefined` and never throws. Shared by the readout, the stats and the door model of the Rack Manager.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { UNITS } from './rack-role-words.constants';

export type States = Readonly<Record<string, HAState | undefined>>;
export type Linked = Pick<Item, 'entity' | 'entities'>;
export type Reading = Pick<HAState, 'entity_id' | 'state' | 'attributes'>;

export const GAP: readonly string[] = ['unavailable', 'unknown', 'none', ''];
export const lower = (s: string): string => s.trim().toLowerCase();
export const wordsOf = (s: string): string[] =>
  lower(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
export const clamp01 = (n: number): number =>
  Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;

/** The ids a piece of equipment links, the primary first, without repeats. */
export const linkedIds = (item: Linked): string[] => [
  ...new Set([item.entity, ...(item.entities ?? [])].filter((id): id is string => !!id)),
];

/** The number a state holds, or undefined for unavailable, unknown, empty and anything that is not a finite number. */
export function numberOf(st: Pick<HAState, 'state'> | undefined): number | undefined {
  if (!st || typeof st.state !== 'string' || GAP.includes(lower(st.state))) return undefined;
  const n = Number(st.state);
  return Number.isFinite(n) ? n : undefined;
}

export const unitOf = (st: Reading | undefined): string =>
  lower(st?.attributes?.unit_of_measurement ?? '');

/** Watts of a power reading (kW and mW converted). */
export function wattsOf(st: Reading | undefined): number | undefined {
  const n = numberOf(st);
  if (n === undefined) return undefined;
  const u = unitOf(st);
  return u === 'kw' ? n * 1000 : u === 'mw' ? n / 1000 : n;
}

/** Degrees Celsius of a temperature reading (Fahrenheit converted). */
export function celsiusOf(st: Reading | undefined): number | undefined {
  const n = numberOf(st);
  if (n === undefined) return undefined;
  return UNITS.fahrenheit.includes(unitOf(st)) ? ((n - 32) * 5) / 9 : n;
}

/** Minutes of a duration reading: seconds, minutes (also the default when no unit is given), hours or days. */
export function minutesOf(st: Reading | undefined): number | undefined {
  const n = numberOf(st);
  if (n === undefined) return undefined;
  const u = unitOf(st);
  if (['s', 'sec', 'secs', 'second', 'seconds'].includes(u)) return n / 60;
  if (['h', 'hr', 'hour', 'hours'].includes(u)) return n * 60;
  if (['d', 'day', 'days'].includes(u)) return n * 1440;
  return n;
}

const SI: Record<string, number> = { '': 1, k: 1e3, m: 1e6, g: 1e9, t: 1e12 };
/** Megabits per second of a traffic reading (`B/s`, `kB/s`, `MB/s`, `Mbit/s`, `Gbps` ...); undefined for another unit. */
export function mbitOf(st: Reading | undefined): number | undefined {
  const n = numberOf(st);
  const u = unitOf(st);
  if (n === undefined || !UNITS.traffic.test(u)) return undefined;
  const bits = /bit|bps$/.test(u) ? 1 : 8;
  return (n * bits * (SI[u[0]] ?? 1)) / 1e6;
}

/** Calm text for a span: "12 min", "3 h 5 min", "4 d 2 h". Under a minute says so. */
export function spanText(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'under a minute';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}

/** A number for a chip: whole above 100, one decimal below. */
export const fmt = (n: number): string =>
  String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
