// Presence radars on the plan: what a sensor item sees (angle, range, unit of its coordinates) and how a target it reports (x sideways, y forward, in its own units)
// becomes a point on the plan. The sensor's position and aim are the plan item's own `x`, `y` and `rot`; the rest are item params (`fov`, `range`, `occUnit`, `occFlip`, `occTurn`),
// so no plan field is added and everything is part of the plan's undo, export and import. Pure.
import { clamp } from '@/core/utils/math-util.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Pt } from '@/features/plans/domain/plan.model';

export const UNITS = ['mm', 'cm', 'm'] as const;
export type Unit = (typeof UNITS)[number];
export const UNIT_M: Record<Unit, number> = { mm: 0.001, cm: 0.01, m: 1 };

/** The catalog kinds that are presence or motion sensors (src/features/catalog/domain/catalog-sensors.utils.ts). */
export const isPresenceKind = (kind: string): boolean =>
  /^sn_(ceiling_presence|presence_wall|pir_)/.test(kind);

export const FOV_RANGE = { fovMin: 20, fovMax: 360, rangeMin: 1, rangeMax: 12 } as const;

export type SensorField = {
  /** Degrees of the cone in front of the sensor; 360 sees all around (a ceiling sensor). */
  fov: number;
  range: number;
  /** The unit of the coordinates it reports. */
  unit: Unit;
  /** Mirror left and right: some radars count x the other way. */
  flip: boolean;
  /** Extra turn (degrees) when the radar's forward is not the front of the piece. */
  turn: number;
};

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** What a presence sensor item sees. `unit` is the one its x sensor reports (when known), else millimetres (what ESPHome radars use). */
export function fieldOf(item: Pick<Item, 'kind' | 'params'>, reportedUnit?: Unit): SensorField {
  const ceiling = /ceiling/.test(item.kind);
  const wall = /presence_wall/.test(item.kind);
  const p = item.params;
  const unit = UNITS.find((u) => u === p?.occUnit) ?? reportedUnit ?? 'mm';
  return {
    fov: clamp(num(p?.fov, ceiling ? 360 : wall ? 120 : 100), FOV_RANGE.fovMin, FOV_RANGE.fovMax),
    range: clamp(num(p?.range, ceiling ? 3.5 : 6), FOV_RANGE.rangeMin, FOV_RANGE.rangeMax),
    unit,
    flip: p?.occFlip === true,
    turn: num(p?.occTurn, 0),
  };
}

/** The way the sensor faces on the plan, as a unit vector (the piece faces plan +y at rot 0, like a camera). */
function facing(item: Pick<Item, 'rot'>, turn: number): Pt {
  const r = ((item.rot + turn) * Math.PI) / 180;
  return { x: -Math.sin(r), y: Math.cos(r) };
}

/** A target (`lx` sideways to the sensor's right, `ly` ahead, both in metres) on the plan. */
export function targetToPlan(
  item: Pick<Item, 'x' | 'y' | 'rot'>,
  field: SensorField,
  lx: number,
  ly: number,
): Pt {
  const f = facing(item, field.turn);
  const side = field.flip ? -lx : lx;
  // the right hand of somebody facing (fx, fy) on a y-down plan is (-fy, fx)
  return { x: item.x + f.x * ly - f.y * side, y: item.y + f.y * ly + f.x * side };
}

/** Is a target (metres, sensor frame) inside what the sensor can see: within range and inside the cone. Radars report ghosts outside it. */
export function inField(field: SensorField, lx: number, ly: number): boolean {
  if (Math.hypot(lx, ly) > field.range) return false;
  if (field.fov >= 360) return true;
  return Math.abs((Math.atan2(lx, ly) * 180) / Math.PI) <= field.fov / 2;
}

/** The sensor's own position and the middle of its view, where somebody it just noticed probably stands. */
export function lookPoint(item: Pick<Item, 'x' | 'y' | 'rot'>, field: SensorField): Pt {
  const reach = Math.min(field.range * 0.4, 1.8);
  if (field.fov >= 360) return { x: item.x, y: item.y };
  return targetToPlan(item, field, 0, reach);
}

// ---- what a radar reports ------------------------------------------------------------------------------------------------------------------

export type RawTarget = { x: number; y: number };
export type Reading = {
  /** Targets in the sensor's units, nobody at (0, 0). */
  points: RawTarget[];
  /** A count the sensor reports itself (`target_count`). */
  count?: number;
  /** The unit its coordinate sensors say they use. */
  unit?: Unit;
};

type Pair = { x?: string; y?: string };
type Index = Map<string, Map<number, Pair>>;
const TARGET = /^sensor\.(.+)_target_(\d)_([xy])(?:_position)?$/;
const cache = new WeakMap<Record<string, HAState>, Index>();

/** ESPHome style coordinate sensors (`sensor.<device>_target_1_x`, `_y`) grouped by device name, built once per states map. */
function indexOf(states: Record<string, HAState>): Index {
  const hit = cache.get(states);
  if (hit) return hit;
  const out: Index = new Map();
  for (const id of Object.keys(states)) {
    const m = TARGET.exec(id);
    if (!m) continue;
    const byN = out.get(m[1]) ?? new Map<number, Pair>();
    byN.set(Number(m[2]), { ...byN.get(Number(m[2])), [m[3]]: id });
    out.set(m[1], byN);
  }
  cache.set(states, out);
  return out;
}

const reading = (st: HAState | undefined): number | undefined => {
  if (!st || st.state.trim() === '') return undefined;
  const v = Number(st.state);
  return Number.isFinite(v) ? v : undefined;
};

/** The device name a coordinate group belongs to for this sensor: the longest name the sensor's own name starts with (`office_ld2450_presence` finds `office_ld2450`). */
function groupOf(index: Index, entity: string): Map<number, Pair> | undefined {
  const name = entity.slice(entity.indexOf('.') + 1);
  let best: string | undefined;
  for (const prefix of index.keys())
    if ((name === prefix || name.startsWith(`${prefix}_`)) && prefix.length > (best?.length ?? 0))
      best = prefix;
  return best === undefined ? undefined : index.get(best);
}

const unitOfState = (st: HAState | undefined): Unit | undefined =>
  UNITS.find((u) => u === st?.attributes.unit_of_measurement);

/** The targets a sensor reports: its `targets` attribute, else the coordinate sensors that share its device name. Null when it reports no positions at all. */
export function readTargets(states: Record<string, HAState>, entity: string): Reading | null {
  const st = states[entity];
  const attrs = st?.attributes;
  const count = typeof attrs?.target_count === 'number' ? attrs.target_count : undefined;
  if (attrs?.targets) return { points: attrs.targets.filter((p) => p.x !== 0 || p.y !== 0), count };
  const group = domainOf(entity) === 'binary_sensor' ? groupOf(indexOf(states), entity) : undefined;
  if (!group) return count === undefined ? null : { points: [], count };
  const points: RawTarget[] = [];
  let unit: Unit | undefined;
  for (const pair of group.values()) {
    const sx = pair.x ? states[pair.x] : undefined;
    const x = reading(sx);
    const y = reading(pair.y ? states[pair.y] : undefined);
    unit ??= unitOfState(sx);
    if (x !== undefined && y !== undefined && (x !== 0 || y !== 0)) points.push({ x, y });
  }
  return { points, count, unit };
}

/** The coordinate sensor entities behind a presence sensor (history replay follows them). */
export function targetEntitiesOf(states: Record<string, HAState>, entity: string): string[] {
  const group = domainOf(entity) === 'binary_sensor' ? groupOf(indexOf(states), entity) : undefined;
  return group
    ? [...group.values()].flatMap((p) => [p.x, p.y].filter((e): e is string => !!e))
    : [];
}

/** Targets inside what the sensor can see, as plan points. */
export function planTargets(
  item: Pick<Item, 'kind' | 'x' | 'y' | 'rot' | 'params'>,
  states: Record<string, HAState>,
  entity: string,
): { points: Pt[]; count?: number } | null {
  const r = readTargets(states, entity);
  if (!r) return null;
  const field = fieldOf(item, r.unit);
  const k = UNIT_M[field.unit];
  const points = r.points
    .filter((p) => inField(field, p.x * k, p.y * k))
    .map((p) => targetToPlan(item, field, p.x * k, p.y * k));
  return { points, count: r.count };
}
