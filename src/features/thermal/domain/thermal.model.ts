// The optional thermal settings of a plan (`plan.thermal`) and the optional per-room sensor overrides (`room.sensors`): comfort bands, the open-window heat loss knobs and
// the overheating assumptions. Everything is optional and bounded; a missing field means the documented default (`resolveThermal`). Pure: no React, no store.
import { isRecord } from '@/core/utils/guards.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

/** Room metrics the Rooms layer can colour, in the order the picker shows them. */
export const THERMAL_METRICS = [
  'temperature',
  'humidity',
  'co2',
  'light',
  'noise',
  'occupancy',
  'power',
] as const;
export type ThermalMetric = (typeof THERMAL_METRICS)[number];
export const isThermalMetric = (v: unknown): v is ThermalMetric =>
  THERMAL_METRICS.some((m) => m === v);

/** Metrics a room may name its own sensor for through `room.sensors` (temperature, humidity, presence and power have their own room fields). */
export const SENSOR_OVERRIDES = ['co2', 'light', 'noise'] as const;
export type SensorOverride = (typeof SENSOR_OVERRIDES)[number];
export type RoomSensors = Partial<Record<SensorOverride, string>>;

export type ThermalMass = 'light' | 'medium' | 'heavy';
/** Effective heat capacity per m2 of floor (J per m2 and K), ISO 13790 style classes: timber frame, brick and plaster, concrete. */
export const MASS_J_PER_M2K: Record<ThermalMass, number> = {
  light: 80_000,
  medium: 165_000,
  heavy: 260_000,
};

export type ComfortSettings = {
  tempMin?: number;
  tempMax?: number;
  humMin?: number;
  humMax?: number;
  co2Max?: number;
};
export type LeakSettings = {
  /** How far an open window or door is really open, 0.1..1 (a tilted window is far from 1). */
  openFraction?: number;
  /** Calibration factor on the estimated air flow, 0.2..3: raise it when real losses are bigger than the estimate. */
  ventScale?: number;
  /** Wind speed at the house in m/s when the weather gives none, 0..15. */
  windMs?: number;
  /** Price of one kWh of heat in the home's currency; absent = no cost shown. */
  pricePerKwh?: number;
};
export type OverheatSettings = {
  /** The temperature a room counts as too warm above, degrees C. */
  limit?: number;
  mass?: ThermalMass;
  /** People, appliances and lights in W per m2 of floor, averaged over the day. */
  internalGain?: number;
  /** Heat lost through the envelope and by normal ventilation, W per K per m2 of floor. */
  lossPerM2?: number;
  /** Solar heat gain coefficient of the glass (g value): the share of sun power that gets in. */
  glassG?: number;
  /** The design day used by the summer preset: warmest and coolest outdoor temperature. */
  presetHigh?: number;
  presetLow?: number;
};
export type ThermalSettings = {
  comfort?: ComfortSettings;
  leak?: LeakSettings;
  overheat?: OverheatSettings;
};

export const DEFAULT_COMFORT = { tempMin: 19, tempMax: 24, humMin: 40, humMax: 60, co2Max: 1000 };
export const DEFAULT_LEAK = { openFraction: 0.5, ventScale: 1, windMs: 2 };
export const DEFAULT_OVERHEAT = {
  limit: 26,
  mass: 'medium' as ThermalMass,
  internalGain: 2,
  lossPerM2: 2.2,
  glassG: 0.6,
  presetHigh: 31,
  presetLow: 18,
};

export type ResolvedThermal = {
  comfort: typeof DEFAULT_COMFORT;
  leak: typeof DEFAULT_LEAK & { pricePerKwh?: number };
  overheat: typeof DEFAULT_OVERHEAT;
};

type Bound = readonly [number, number];
const BOUNDS: Record<string, Bound> = {
  tempMin: [5, 30],
  tempMax: [10, 40],
  humMin: [0, 90],
  humMax: [10, 100],
  co2Max: [400, 5000],
  openFraction: [0.1, 1],
  ventScale: [0.2, 3],
  windMs: [0, 15],
  pricePerKwh: [0, 10],
  limit: [18, 40],
  internalGain: [0, 30],
  lossPerM2: [0.2, 6],
  glassG: [0.1, 0.9],
  presetHigh: [10, 50],
  presetLow: [-10, 35],
};

function num(v: unknown, key: string): number | undefined {
  const [lo, hi] = BOUNDS[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
}

/** Keeps only the known numeric keys of a record, clamped; undefined when nothing is left. */
function pick<K extends string>(
  raw: unknown,
  keys: readonly K[],
): Partial<Record<K, number>> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<Record<K, number>> = {};
  for (const k of keys) {
    const n = num(raw[k], k);
    if (n !== undefined) out[k] = n;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A value read from a plan that may be old, hand edited or malicious, made valid. Undefined when it holds nothing. */
export function sanitizeThermal(raw: unknown): ThermalSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const comfort = pick(raw.comfort, ['tempMin', 'tempMax', 'humMin', 'humMax', 'co2Max']);
  const leak = pick(raw.leak, ['openFraction', 'ventScale', 'windMs', 'pricePerKwh']);
  const oh = pick(raw.overheat, [
    'limit',
    'internalGain',
    'lossPerM2',
    'glassG',
    'presetHigh',
    'presetLow',
  ]);
  const rawMass = isRecord(raw.overheat) ? raw.overheat.mass : undefined;
  const mass: ThermalMass | undefined =
    rawMass === 'light' || rawMass === 'medium' || rawMass === 'heavy' ? rawMass : undefined;
  const overheat: OverheatSettings | undefined =
    oh || mass ? { ...oh, ...(mass ? { mass } : {}) } : undefined;
  const out: ThermalSettings = {
    ...(comfort ? { comfort } : {}),
    ...(leak ? { leak } : {}),
    ...(overheat ? { overheat } : {}),
  };
  if (out.comfort?.tempMin !== undefined && out.comfort.tempMax !== undefined) {
    if (out.comfort.tempMin >= out.comfort.tempMax) delete out.comfort.tempMin;
  }
  if (out.comfort?.humMin !== undefined && out.comfort.humMax !== undefined) {
    if (out.comfort.humMin >= out.comfort.humMax) delete out.comfort.humMin;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Defaults filled in. A band whose ends cross falls back to the defaults for both ends. */
export function resolveThermal(plan: Pick<Plan, 'thermal'>): ResolvedThermal {
  const t = sanitizeThermal(plan.thermal) ?? {};
  const comfort = { ...DEFAULT_COMFORT, ...t.comfort };
  if (comfort.tempMin >= comfort.tempMax) {
    comfort.tempMin = DEFAULT_COMFORT.tempMin;
    comfort.tempMax = DEFAULT_COMFORT.tempMax;
  }
  if (comfort.humMin >= comfort.humMax) {
    comfort.humMin = DEFAULT_COMFORT.humMin;
    comfort.humMax = DEFAULT_COMFORT.humMax;
  }
  return {
    comfort,
    leak: { ...DEFAULT_LEAK, ...t.leak },
    overheat: { ...DEFAULT_OVERHEAT, ...t.overheat },
  };
}

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/** `room.sensors` made valid: only the known keys, each a well-formed entity id. Undefined when empty. */
export function sanitizeRoomSensors(raw: unknown): RoomSensors | undefined {
  if (!isRecord(raw)) return undefined;
  const out: RoomSensors = {};
  for (const k of SENSOR_OVERRIDES) {
    const v = raw[k];
    if (typeof v === 'string' && v.length <= 255 && ENTITY.test(v)) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A plan loaded from anywhere: `thermal` and the rooms' `sensors` made valid. The same object when nothing needs fixing, and a plan without them stays without. */
export function withThermal(plan: Plan): Plan {
  const hasRoom = plan.rooms.some((r) => r.sensors !== undefined);
  if (plan.thermal === undefined && !hasRoom) return plan;
  let next = plan;
  if (plan.thermal !== undefined) {
    const clean = sanitizeThermal(plan.thermal);
    if (JSON.stringify(clean) !== JSON.stringify(plan.thermal)) {
      const { thermal: _dropped, ...rest } = plan;
      next = clean ? { ...rest, thermal: clean } : rest;
    }
  }
  if (hasRoom) {
    const rooms = next.rooms.map((r): Room => {
      if (r.sensors === undefined) return r;
      const clean = sanitizeRoomSensors(r.sensors);
      if (JSON.stringify(clean) === JSON.stringify(r.sensors)) return r;
      const { sensors: _s, ...rest } = r;
      return clean ? { ...rest, sensors: clean } : rest;
    });
    if (rooms.some((r, i) => r !== next.rooms[i])) next = { ...next, rooms };
  }
  return next;
}

/** The plan with `thermal` replaced by a merge of these settings (an empty result removes the field). */
export function withThermalPatch(plan: Plan, patch: ThermalSettings): Plan {
  const merged = sanitizeThermal({
    comfort: { ...plan.thermal?.comfort, ...patch.comfort },
    leak: { ...plan.thermal?.leak, ...patch.leak },
    overheat: { ...plan.thermal?.overheat, ...patch.overheat },
  });
  const { thermal: _old, ...rest } = plan;
  return merged ? { ...rest, thermal: merged } : rest;
}

/** The room's sensor overrides with one changed (an undefined entity clears it); undefined when none is left, so the room drops the field. */
export function setRoomSensor(
  sensors: RoomSensors | undefined,
  key: SensorOverride,
  entity: string | undefined,
): RoomSensors | undefined {
  const { [key]: _old, ...rest } = sensors ?? {};
  return sanitizeRoomSensors(entity ? { ...rest, [key]: entity } : rest);
}
