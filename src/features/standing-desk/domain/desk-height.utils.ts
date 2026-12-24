// Height of a height adjustable (sit-stand) desk: the range of its kind (`Def.lift`), what a piece stores (`item.params.height` and the four memory slots), the
// presets and how far the desktop is above the pose its parts are drawn in. Pure; the 3D view and the inspector read it, the plan stores it.
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';

/** "Sitting" preset (m): a normal desk height, also what a desk that never had its height set stands at (clamped into its own range). */
export const DESK_SIT = 0.72;
/** "Standing" preset (m): elbows at a right angle for a person of about 1.75 m (clamped into the desk's range). */
export const DESK_STAND = 1.1;
/** Memory slots on the keypad and in the inspector. */
export const MEMORY_SLOTS = 4;
/** A keypad tap moves the desk this much (m). */
export const DESK_NUDGE = 0.03;

export type DeskRange = { lo: number; hi: number };
type Params = Item['params'];

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Millimetre precision: what is stored and compared. */
export const snapHeight = (h: number) => Math.round(h * 1000) / 1000;

/** The height range of a catalog kind, or null when it is not a height adjustable desk. */
export function deskRange(def: Def | undefined): DeskRange | null {
  return def?.lift ? { lo: def.lift.lo, hi: def.lift.hi } : null;
}
export const isDeskKind = (kind: string) => !!CATALOG[kind]?.lift;

export const clampHeight = (r: DeskRange, h: number) => Math.min(r.hi, Math.max(r.lo, h));

/** The desktop height an item stands at: its stored height kept inside the range (garbage in the plan file reads as the sitting height), else the sitting preset. */
export function deskHeight(params: Params, r: DeskRange): number {
  const stored = params?.height;
  return snapHeight(clampHeight(r, finite(stored) ? stored : DESK_SIT));
}

/** The two presets a kind offers, each inside its range. */
export function deskPresets(r: DeskRange): { sit: number; stand: number } {
  return {
    sit: snapHeight(clampHeight(r, DESK_SIT)),
    stand: snapHeight(clampHeight(r, DESK_STAND)),
  };
}

/** What a memory slot (1..4) holds, or null when it is empty. Slot 1 is the sitting and slot 2 the standing preset until they are stored over. */
export function deskMemory(params: Params, r: DeskRange, slot: number): number | null {
  const stored = params?.[`mem${slot}`];
  if (finite(stored)) return snapHeight(clampHeight(r, stored));
  const p = deskPresets(r);
  return slot === 1 ? p.sit : slot === 2 ? p.stand : null;
}

/** `params` with the desk at `h` (clamped, to the millimetre); a desk at its default sitting height keeps no `height` at all. */
export function withDeskHeight(params: Params, r: DeskRange, h: number): Params {
  const height = snapHeight(clampHeight(r, h));
  return setParam(params, 'height', height === deskPresets(r).sit ? undefined : height);
}

/** `params` with memory slot `slot` (1..4) set to `h`. */
export function withDeskMemory(params: Params, r: DeskRange, slot: number, h: number): Params {
  if (!Number.isInteger(slot) || slot < 1 || slot > MEMORY_SLOTS) return params;
  return setParam(params, `mem${slot}`, snapHeight(clampHeight(r, h)));
}

function setParam(params: Params, key: string, value: number | undefined): Params {
  const next: NonNullable<Params> = { ...params };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length ? next : undefined;
}

/** How far the desktop is above the pose the parts are drawn in (metres, 0 for a piece that is not a desk). */
export function deskLift(item: Pick<Item, 'kind' | 'params'>, def?: Def): number {
  const d = def ?? CATALOG[item.kind];
  const r = deskRange(d);
  return r ? Math.max(0, deskHeight(item.params, r) - r.lo) : 0;
}

/** Home Assistant domains a desk can follow: a cover (position), a number (height), a sensor (height, read only) or a binary_sensor (contact: standing or sitting, read only). Undefined for anything that is not a desk. */
export const deskDomains = (kind: string): string[] | undefined =>
  isDeskKind(kind) ? ['cover', 'number', 'input_number', 'sensor', 'binary_sensor'] : undefined;
