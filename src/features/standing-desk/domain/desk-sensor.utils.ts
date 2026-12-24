// A desk that follows a contact sensor (a Home Assistant binary_sensor): on means standing, or sitting when inverted. The sensor only reports, so the 3D desk travels between two
// configured heights at the configured speed from the moment the sensor flips. The settings live in `item.params` (`deskSit`, `deskStand` in metres, `deskSpeed` in m/s,
// `deskInvert`), all optional: an item without them uses the defaults below. Pure; the drive reads it every frame, the inspector edits it.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { clampHeight, deskPresets, snapHeight, type DeskRange } from './desk-height.utils';
import type { Item } from '@/features/plans/domain/plan.model';

type Params = Item['params'];

/** Calibration knob: travel speed (m/s) of typical motorised desk legs, 3.8 cm/s: a 40 cm stroke takes about ten seconds. Set to the real controller's speed per desk. */
export const SENSOR_DESK_SPEED = 0.038;
/** Slowest and fastest speed the inspector accepts (m/s). */
export const SPEED_RANGE = { lo: 0.005, hi: 0.2 } as const;
/** The standing height stays at least this far above the sitting height (m). */
export const MIN_STROKE = 0.05;
/** Seconds the desk takes to reach its full speed or to stop: the ease in and out of the picture. */
export const SENSOR_EASE_S = 1.5;
/** The drawn height is at its target when this close (m). */
const AT_TARGET = 0.005;

/** Device classes a desk position sensor is most likely to have: listed first by the picker; any other binary_sensor is offered under "show all". */
export const SENSOR_CLASSES = [
  'door',
  'window',
  'opening',
  'garage_door',
  'occupancy',
  'moving',
  'running',
] as const;

export type SensorCfg = { sit: number; stand: number; speed: number; invert: boolean };
export type SensorKey = 'deskSit' | 'deskStand' | 'deskSpeed' | 'deskInvert';

/** Is the entity a contact sensor, i.e. something that reports on or off and cannot be told to move? */
export const isDeskSensor = (entity: string | undefined): boolean =>
  !!entity && domainOf(entity) === 'binary_sensor';

/** Does a binary sensor of this device class belong in the short list of the picker? */
export const isLikelySensor = (st: HAState): boolean =>
  (SENSOR_CLASSES as readonly string[]).includes(st.attributes.device_class ?? '');

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const clampSpeed = (v: number) =>
  Math.round(Math.min(SPEED_RANGE.hi, Math.max(SPEED_RANGE.lo, v)) * 10000) / 10000;

/** The two heights kept apart by at least `MIN_STROKE` inside the range; `edited` says which one gives way when they would meet. */
function spread(
  r: DeskRange,
  sit: number,
  stand: number,
  edited: 'sit' | 'stand',
): [number, number] {
  let a = snapHeight(clampHeight(r, sit));
  let b = snapHeight(clampHeight(r, stand));
  if (b - a < MIN_STROKE - 1e-9) {
    if (edited === 'stand') b = snapHeight(Math.min(r.hi, a + MIN_STROKE));
    else a = snapHeight(Math.max(r.lo, b - MIN_STROKE));
    a = snapHeight(Math.max(r.lo, Math.min(a, b - MIN_STROKE)));
  }
  return [a, b];
}

/** What a desk's sensor settings are: stored values kept inside the desk's travel, the presets of its kind and 3.8 cm/s for what is missing or garbage. */
export function deskSensorCfg(params: Params, r: DeskRange): SensorCfg {
  const p = deskPresets(r);
  const [sit, stand] = spread(
    r,
    num(params?.deskSit) ?? p.sit,
    num(params?.deskStand) ?? p.stand,
    'stand',
  );
  const speed = num(params?.deskSpeed);
  return {
    sit,
    stand,
    speed: speed === null ? SENSOR_DESK_SPEED : clampSpeed(speed),
    invert: params?.deskInvert === true,
  };
}

const isDefault = (key: SensorKey, v: number | boolean, r: DeskRange) => {
  const p = deskPresets(r);
  return key === 'deskSit'
    ? v === p.sit
    : key === 'deskStand'
      ? v === p.stand
      : key === 'deskSpeed'
        ? v === SENSOR_DESK_SPEED
        : v === false;
};

/** `params` with one sensor setting changed and validated against the desk's travel; a value equal to the default is not stored. */
export function withSensorSetting(
  params: Params,
  r: DeskRange,
  key: SensorKey,
  value: number | boolean,
): Params {
  const cfg = deskSensorCfg(params, r);
  const next: SensorCfg = { ...cfg };
  if (key === 'deskInvert') next.invert = value === true;
  else if (key === 'deskSpeed') next.speed = clampSpeed(Number(value));
  else {
    const edited = key === 'deskSit' ? 'sit' : 'stand';
    const [sit, stand] = spread(
      r,
      key === 'deskSit' ? Number(value) : cfg.sit,
      key === 'deskStand' ? Number(value) : cfg.stand,
      edited,
    );
    next.sit = sit;
    next.stand = stand;
  }
  const out: NonNullable<Params> = { ...params };
  const store: [SensorKey, number | boolean][] = [
    ['deskSit', next.sit],
    ['deskStand', next.stand],
    ['deskSpeed', next.speed],
    ['deskInvert', next.invert],
  ];
  for (const [k, v] of store) {
    if (isDefault(k, v, r)) delete out[k];
    else out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The height the sensor asks for, or null when it says nothing usable (unavailable, unknown, not there): the desk then stays where it is. */
export function sensorTarget(st: HAState | undefined, cfg: SensorCfg): number | null {
  if (!st || (st.state !== 'on' && st.state !== 'off')) return null;
  const up = (st.state === 'on') !== cfg.invert;
  return up ? cfg.stand : cfg.sit;
}

/** Acceleration and braking (m/s^2) that give a desk at `speed` its ease in and out. */
export const sensorAccel = (speed: number) => speed / SENSOR_EASE_S;

export type DeskPhase = 'unavailable' | 'rising' | 'lowering' | 'standing' | 'sitting';

/** What a desk is doing for the tip: where it is drawn (`shown`) against where it is heading (`aim`), and whether the sensor says anything. */
export function deskPhase(a: {
  shown: number;
  aim: number;
  cfg: SensorCfg;
  known: boolean;
}): DeskPhase {
  if (!a.known) return 'unavailable';
  if (Math.abs(a.aim - a.shown) > AT_TARGET) return a.aim > a.shown ? 'rising' : 'lowering';
  return a.aim >= (a.cfg.sit + a.cfg.stand) / 2 ? 'standing' : 'sitting';
}

/** Whole seconds a full stroke takes at the configured speed, ease included (for the inspector's note). */
export const strokeSeconds = (cfg: SensorCfg) =>
  Math.round((cfg.stand - cfg.sit) / cfg.speed + SENSOR_EASE_S);
