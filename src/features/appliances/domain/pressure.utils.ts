// Atmospheric (barometric) pressure: which Home Assistant entity carries it, plausible values, the sea-level correction and the wall barometer's dial. The units are
// src/core/lib/pressure-unit.utils.ts, the tendency and the Zambretti indication pressure-trend.utils.ts. Pure. Sources and the maths are in docs/pressure.md.
import {
  displayUnit,
  ATMOSPHERIC_UNITS,
  toHpa,
  unitKey,
  type PressureUnit,
} from '@/core/lib/pressure-unit.utils';

/** What this module reads of a Home Assistant state: any `HAState` fits, and so does a bare `{ entity_id, state, attributes }` from a test or the history route. */
export type PressureEntity = {
  entity_id: string;
  state: string;
  attributes: Readonly<Record<string, unknown>>;
};
type Ent = PressureEntity;

// ---- plausible values ---------------------------------------------------------------------------------------------------------------------------

/** Sea-level pressure on Earth has stayed between 870 hPa (typhoon Tip, 1979) and 1084.8 hPa (Siberian high, 2001). Anything else from a heuristic match is not a barometer. */
export const SEA_LEVEL_RANGE = { min: 870, max: 1085 } as const;
/** A reading at the station's own altitude can be lower (Denver 840 hPa, La Paz 650 hPa): the wider range for an entity Home Assistant itself calls atmospheric pressure. */
export const STATION_RANGE = { min: 300, max: 1100 } as const;
export const inRange = (hpa: number, r: { min: number; max: number }) =>
  hpa >= r.min && hpa <= r.max;

// ---- sea-level correction ---------------------------------------------------------------------------------------------------------------------

/**
 * Pressure reduced to sea level from a reading at `elevationM` metres: P0 = P * (1 - 0.0065 h / (T + 0.0065 h + 273.15)) ^ -5.257, the WMO-style barometric formula
 * (the one on the Wikipedia "Atmospheric pressure" page and in the SAS Zambretti example). `tempC` is the air temperature at the station; without it the International
 * Standard Atmosphere's 15 C at sea level (T = 15 - 0.0065 h) is used, which also keeps the corrected value free of the temperature's daily swing.
 */
export function seaLevelFromStation(hpa: number, elevationM: number, tempC?: number): number {
  if (!Number.isFinite(hpa) || !Number.isFinite(elevationM) || elevationM === 0) return hpa;
  const h = Math.min(9000, Math.max(-500, elevationM));
  const t = tempC !== undefined && Number.isFinite(tempC) ? tempC : 15 - 0.0065 * h;
  return hpa * (1 - (0.0065 * h) / (t + 0.0065 * h + 273.15)) ** -5.257;
}

// ---- which entity is the barometer --------------------------------------------------------------------------------------------------------------

/** Whether a value is at sea level, at the station's own altitude, or the entity does not say. */
export type PressureLevel = 'sea' | 'station' | 'unknown';

const edge = (alts: string) => new RegExp(`(?<![a-z0-9])(?:${alts})(?![a-z0-9])`);
/** The words that make a sensor a barometer: BME280, BMP280 ... are the chips ESPHome and Tasmota users name their pressure sensors after. */
const NAMES_PRESSURE = /pressure|barometer|barometric|(?<![a-z0-9])baro(?![a-z0-9])|bm[pe]\d{3}/;
/** Pipes, tyres, boilers, blood and vapour have pressure too. Only a device class of atmospheric_pressure overrules these words. */
const NAMES_OTHER =
  /tyre|tire|water|gas|pipe|oil|boiler|heating|cylinder|compressor|blood|differential|filter|pump|hydraulic|steam|vapou?r|dew|osmosis|well|pool|irrigation|brake|fuel|vacuum|systolic|diastolic|tank/;
const NAMES_SEA = edge('sea[ _-]?level|slp|mslp|qnh|msl|relative|reduced');
const NAMES_STATION = edge('station|absolute|abs|qfe|raw');

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const nameOf = (st: Ent): string =>
  `${st.entity_id} ${text(st.attributes.friendly_name)}`.toLowerCase();
const isNum = (s: string) => s.trim() !== '' && Number.isFinite(Number(s));
const UNKNOWN_STATE = ['unavailable', 'unknown', ''];
/** Home Assistant's two device classes that can be this: `pressure` is for anything from a gas line to a barometer. */
const CLASS_ATMOSPHERIC = 'atmospheric_pressure';
const CLASS_PRESSURE = 'pressure';

type Match = { level: PressureLevel; byClass: boolean };

/** What the metadata of a `sensor.*` says (class, unit, name); the value is checked by the caller. Undefined = not a barometer. */
function sensorMatch(st: Ent): Match | undefined {
  const name = nameOf(st);
  const cls = text(st.attributes.device_class);
  const unit = unitKey(st.attributes.unit_of_measurement);
  const level: PressureLevel = NAMES_SEA.test(name)
    ? 'sea'
    : NAMES_STATION.test(name)
      ? 'station'
      : 'unknown';
  if (cls === CLASS_ATMOSPHERIC) return { level, byClass: true };
  if (NAMES_OTHER.test(name) || !NAMES_PRESSURE.test(name)) return undefined;
  // `pressure` (ESPHome's BME280 uses it) and no class at all: only a unit a barometer reports in, never bar or psi
  if (cls !== '' && cls !== CLASS_PRESSURE) return undefined;
  if (!unit || !ATMOSPHERIC_UNITS.includes(unit)) return undefined;
  return { level, byClass: false };
}

/** The pressure in hPa a `sensor.*` state reports, or undefined (no number, unknown unit, implausible). A sensor Home Assistant classes as atmospheric_pressure may read as low as a mountain station, any other the sea-level range. */
function sensorHpa(st: Ent, byClass: boolean): number | undefined {
  if (UNKNOWN_STATE.includes(st.state) || !isNum(st.state)) return undefined;
  const rawUnit = st.attributes.unit_of_measurement;
  // Home Assistant insists on a unit with the class, but an old template sensor may lack one: assume hPa and let the range decide
  const hpa = toHpa(Number(st.state), rawUnit === undefined || rawUnit === '' ? 'hPa' : rawUnit);
  if (hpa === undefined) return undefined;
  return inRange(hpa, byClass ? STATION_RANGE : SEA_LEVEL_RANGE) ? hpa : undefined;
}

/** A weather entity's `pressure` in hPa and the unit it reports in. Without a `pressure_unit` (older integrations) the unit is guessed from the value: 20 to 35 is inHg, 640 to 815 mmHg, else hPa. */
function weatherRead(st: Ent): { hpa: number; unit: PressureUnit } | undefined {
  if (UNKNOWN_STATE.includes(st.state)) return undefined;
  const v = st.attributes.pressure;
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const given = st.attributes.pressure_unit;
  const unit =
    given !== undefined
      ? given
      : v >= 20 && v <= 35
        ? 'inHg'
        : v >= 640 && v <= 815
          ? 'mmHg'
          : 'hPa';
  const hpa = toHpa(v, unit);
  return hpa !== undefined && inRange(hpa, SEA_LEVEL_RANGE)
    ? { hpa, unit: displayUnit('auto', unit) }
    : undefined;
}

const domainOf = (id: string) => id.slice(0, id.indexOf('.'));

/**
 * Whether an entity is a barometer by what it is (device class, unit, name), whatever it reads right now: the entity picker lists these under "Pressure sensors"
 * and an `unavailable` one is still one. A reading that is a number but not a plausible pressure is not.
 */
export function isPressureEntity(st: Ent): boolean {
  const domain = domainOf(st.entity_id);
  if (domain === 'weather')
    return (
      st.attributes.pressure !== undefined &&
      (UNKNOWN_STATE.includes(st.state) || weatherRead(st) !== undefined)
    );
  if (domain !== 'sensor') return false;
  const m = sensorMatch(st);
  if (!m) return false;
  return UNKNOWN_STATE.includes(st.state) || sensorHpa(st, m.byClass) !== undefined;
}

/** A barometer reading, before the sea-level correction. */
export type PressureSensor = {
  entity: string;
  name: string;
  hpa: number;
  level: PressureLevel;
  byClass: boolean;
  source: 'sensor' | 'weather';
  unit: PressureUnit;
};

const friendly = (st: Ent) => text(st.attributes.friendly_name) || st.entity_id;

/** The pressure an entity reports right now in hPa, whether it is a sensor or a weather entity; undefined when it has no usable number. A hand-picked entity gets the wide range. */
export function entityHpa(st: Ent | undefined): number | undefined {
  if (!st) return undefined;
  const domain = domainOf(st.entity_id);
  if (domain === 'weather') return weatherRead(st)?.hpa;
  return domain === 'sensor' ? sensorHpa(st, true) : undefined;
}

function readOne(st: Ent): PressureSensor | undefined {
  const domain = domainOf(st.entity_id);
  if (domain === 'weather') {
    const w = weatherRead(st);
    return (
      w && {
        entity: st.entity_id,
        name: friendly(st),
        hpa: w.hpa,
        level: 'sea',
        byClass: false,
        source: 'weather',
        unit: w.unit,
      }
    );
  }
  const m = domain === 'sensor' ? sensorMatch(st) : undefined;
  const hpa = m && sensorHpa(st, m.byClass);
  return m && hpa !== undefined
    ? {
        entity: st.entity_id,
        name: friendly(st),
        hpa,
        level: m.level,
        byClass: m.byClass,
        source: 'sensor',
        unit: displayUnit('auto', st.attributes.unit_of_measurement),
      }
    : undefined;
}

/** Every barometer with a usable reading: sensors with the atmospheric class, sensors named like one with a pressure unit, and weather entities with a `pressure`. Sorted by entity id. */
export function pressureSensors(states: Readonly<Record<string, Ent>>): PressureSensor[] {
  return Object.values(states)
    .map(readOne)
    .filter((p): p is PressureSensor => p !== undefined)
    .sort((a, b) => a.entity.localeCompare(b.entity));
}

/** The best entity when the owner has not chosen one: sea level first (it is what weather maps and the Zambretti forecaster use), then the weather entity, then a class-checked sensor, then the rest. */
const rank = (p: PressureSensor): number => {
  if (p.source === 'sensor' && p.level === 'sea') return 0;
  if (p.source === 'weather') return 1;
  if (p.level === 'unknown' && p.byClass) return 2;
  if (p.level === 'unknown') return 3;
  return 4;
};

export type PressureOpts = {
  /** The entity the owner chose; used when it reads a usable value, else the automatic choice is. */
  entity?: string;
  /** The home's height above sea level in metres, and whether to reduce a station reading to sea level with it. A sensor that says it is at sea level is never corrected. */
  elevationM?: number;
  correct?: boolean;
};

export type PressureReading = {
  entity: string;
  name: string;
  /** The pressure to show and to forecast with: at sea level when it was corrected. */
  hpa: number;
  /** What the entity reported. */
  rawHpa: number;
  level: PressureLevel;
  source: 'sensor' | 'weather';
  corrected: boolean;
  /** The unit Auto shows. */
  unit: PressureUnit;
};

/** The barometer reading the Live views show, or null when the home has none. */
export function pressureReading(
  states: Readonly<Record<string, Ent>>,
  opts: PressureOpts = {},
): PressureReading | null {
  const chosen = opts.entity ? states[opts.entity] : undefined;
  // a hand-picked sensor skips the name heuristics: the owner said it is the barometer
  const picked =
    chosen &&
    (readOne(chosen) ??
      (domainOf(chosen.entity_id) === 'sensor' ? manualSensor(chosen) : undefined));
  const best =
    picked ??
    [...pressureSensors(states)].sort(
      (a, b) => rank(a) - rank(b) || a.entity.localeCompare(b.entity),
    )[0];
  if (!best) return null;
  const correct =
    !!opts.correct &&
    best.source === 'sensor' &&
    best.level !== 'sea' &&
    typeof opts.elevationM === 'number' &&
    opts.elevationM !== 0;
  const hpa = correct ? seaLevelFromStation(best.hpa, opts.elevationM ?? 0) : best.hpa;
  return {
    entity: best.entity,
    name: best.name,
    hpa,
    rawHpa: best.hpa,
    level: correct ? 'sea' : best.level,
    source: best.source,
    corrected: correct,
    unit: best.unit,
  };
}

function manualSensor(st: Ent): PressureSensor | undefined {
  const hpa = sensorHpa(st, true);
  return hpa === undefined
    ? undefined
    : {
        entity: st.entity_id,
        name: friendly(st),
        hpa,
        level: 'unknown',
        byClass: true,
        source: 'sensor',
        unit: displayUnit('auto', st.attributes.unit_of_measurement),
      };
}

// ---- the wall barometer's dial ----------------------------------------------------------------------------------------------------------------------

/** The scale of the catalogue barometer: the needle sweeps this range, and the classic dial words sit at these pressures. */
export const DIAL = {
  min: 960,
  max: 1060,
  marks: [
    { hpa: 980, word: 'RAIN' },
    { hpa: 1013, word: 'CHANGE' },
    { hpa: 1040, word: 'FAIR' },
  ],
} as const;

/** Where the needle stands, 0 at the bottom of the scale and 1 at the top; clamped, so a freak reading pins it instead of spinning it. */
export const dialFraction = (hpa: number): number =>
  Math.min(1, Math.max(0, (hpa - DIAL.min) / (DIAL.max - DIAL.min)));

/** Rotation about local +z for an upright wall needle: low pressure at lower left, high at lower right, clockwise through 270 degrees. */
export const dialAngle = (hpa: number): number => (0.5 - dialFraction(hpa)) * Math.PI * 1.5;
