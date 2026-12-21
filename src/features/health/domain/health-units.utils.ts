// Units: what Home Assistant reports (m, km, mi, kg, lb, kcal, kJ, min, h, bpm, %, ms, ...) into the base unit of a metric and back to what the owner reads (metric or imperial). Pure.
import type { BaseUnit, UnitSystem } from './health.model';

/** Unit text without case, spaces and the degree or micro marks: `"Beats/min"` and `"beats/min"` are the same unit. */
export const normUnit = (u: string | undefined): string =>
  (u ?? '').toLowerCase().replace(/\s+/g, '').replace('°', '').replace('μ', 'u');

/** Each base unit: the units Home Assistant may report for it and the factor into the base. An absent unit is read as the base itself. */
const TO_BASE: Record<BaseUnit, Record<string, number>> = {
  steps: { steps: 1, step: 1, count: 1 },
  floors: { floors: 1, floor: 1, flights: 1, flight: 1, count: 1 },
  m: { m: 1, km: 1000, mi: 1609.344, ft: 0.3048, yd: 0.9144, cm: 0.01 },
  kg: { kg: 1, g: 0.001, lb: 0.45359237, lbs: 0.45359237, oz: 0.028349523, st: 6.35029318 },
  kcal: { kcal: 1, cal: 0.001, kj: 0.239005736, j: 0.000239005736, wh: 0.859845, kwh: 859.845 },
  min: { min: 1, mins: 1, minutes: 1, h: 60, hr: 60, hrs: 60, hours: 60, s: 1 / 60, sec: 1 / 60 },
  hours: { h: 1, hr: 1, hrs: 1, hours: 1, min: 1 / 60, s: 1 / 3600 },
  brpm: { 'breaths/min': 1, brpm: 1, '/min': 1, 'count/min': 1, bpm: 1, rpm: 1 },
  bpm: { bpm: 1, 'beats/min': 1, '/min': 1, 'count/min': 1, rpm: 1 },
  ms: { ms: 1, s: 1000 },
  pct: { '%': 1 },
  c: { c: 1, f: NaN, k: NaN },
  mmhg: { mmhg: 1, kpa: 7.50062, hpa: 0.750062, mbar: 0.750062 },
  mgdl: { 'mg/dl': 1, 'mmol/l': 18.0182 },
  ml: { ml: 1, l: 1000, cl: 10, dl: 100, floz: 29.5735, 'fl.oz': 29.5735 },
  mps: { 'm/s': 1, 'km/h': 1 / 3.6, 'mi/h': 0.44704, mph: 0.44704 },
  stepsPerMin: { 'steps/min': 1, 'steps/s': 60, 'step/s': 60, 'step/min': 1, '/min': 1 },
  vo2: { 'ml/kg/min': 1, 'ml/(kg*min)': 1, 'ml/min/kg': 1, 'ml/(min*kg)': 1 },
  score: { '': 1, points: 1, pts: 1, score: 1, '%': 1 },
  text: {},
  timestamp: {},
};

/** True when the unit is one this base unit knows (or no unit is given). Used to rank a match down when a name fits but the unit says it is something else. */
export function unitFits(base: BaseUnit, unit: string | undefined): boolean {
  const u = normUnit(unit);
  if (u === '' || base === 'text' || base === 'timestamp') return true;
  return Object.prototype.hasOwnProperty.call(TO_BASE[base], u);
}

/** A reading in the unit Home Assistant reported, in the base unit; null when the number or the unit cannot be read. */
export function toBase(base: BaseUnit, value: number, unit: string | undefined): number | null {
  if (!Number.isFinite(value)) return null;
  const u = normUnit(unit);
  if (base === 'c') {
    if (u === 'f') return ((value - 32) * 5) / 9;
    if (u === 'k') return value - 273.15;
    return u === '' || u === 'c' ? value : null;
  }
  if (base === 'pct') return u === '' || u === '%' ? value : null;
  if (base === 'score' && u === '%') return value;
  const k = u === '' ? 1 : TO_BASE[base][u];
  return typeof k === 'number' && Number.isFinite(k) ? value * k : null;
}

/** A blood oxygen or body fat share some integrations report as 0..1: shown as a percentage. */
export const asPercent = (v: number): number => (v > 0 && v <= 1 ? v * 100 : v);

/** A Home Assistant state text as a number: "1 234.5" and "1234,5" both read; anything else is null. */
export function parseNumber(state: string | undefined): number | null {
  if (state === undefined) return null;
  const t = state.trim().replace(/\s/g, '');
  if (!t) return null;
  const n = /^-?\d+,\d+$/.test(t) ? Number(t.replace(',', '.')) : Number(t);
  return Number.isFinite(n) ? n : null;
}

export type Shown = { value: number; unit: string; digits: number };

const IMPERIAL: Partial<Record<BaseUnit, { unit: string; per: number; digits: number }>> = {
  m: { unit: 'mi', per: 1609.344, digits: 2 },
  kg: { unit: 'lb', per: 0.45359237, digits: 1 },
  ml: { unit: 'fl oz', per: 29.5735, digits: 0 },
  mps: { unit: 'mph', per: 0.44704, digits: 1 },
};

/** A base value for the eye: the unit the owner reads (km or mi for distance, kg or lb, hours for long minutes is left to `health-format.utils`) and a sensible number of decimals. */
export function display(base: BaseUnit, value: number, system: UnitSystem): Shown {
  if (system === 'imperial') {
    if (base === 'c') return { value: (value * 9) / 5 + 32, unit: '°F', digits: 1 };
    const i = IMPERIAL[base];
    if (i) return { value: value / i.per, unit: i.unit, digits: i.digits };
  }
  switch (base) {
    case 'steps':
      return { value, unit: '', digits: 0 };
    case 'floors':
      return { value, unit: '', digits: 0 };
    case 'm':
      return value >= 1000
        ? { value: value / 1000, unit: 'km', digits: 2 }
        : { value, unit: 'm', digits: 0 };
    case 'kg':
      return { value, unit: 'kg', digits: 1 };
    case 'kcal':
      return { value, unit: 'kcal', digits: 0 };
    case 'min':
      return { value, unit: 'min', digits: 0 };
    case 'hours':
      return { value, unit: 'h', digits: 0 };
    case 'bpm':
      return { value, unit: 'bpm', digits: 0 };
    case 'brpm':
      return { value, unit: 'breaths/min', digits: 0 };
    case 'ms':
      return { value, unit: 'ms', digits: 0 };
    case 'pct':
      return { value, unit: '%', digits: 0 };
    case 'c':
      return { value, unit: '°C', digits: 1 };
    case 'mmhg':
      return { value, unit: 'mmHg', digits: 0 };
    case 'mgdl':
      return { value, unit: 'mg/dL', digits: 0 };
    case 'ml':
      return value >= 1000
        ? { value: value / 1000, unit: 'L', digits: 1 }
        : { value, unit: 'ml', digits: 0 };
    case 'mps':
      return { value: value * 3.6, unit: 'km/h', digits: 1 };
    case 'stepsPerMin':
      return { value, unit: 'steps/min', digits: 0 };
    case 'vo2':
      return { value, unit: 'ml/kg/min', digits: 1 };
    case 'score':
      return { value, unit: '', digits: 0 };
    default:
      return { value, unit: '', digits: 0 };
  }
}
