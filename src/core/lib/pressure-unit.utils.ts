// Air pressure units: the unit a person reads pressure in (a display choice of the device, src/core/lib/display.store.ts), conversions from Home Assistant's units and the text for a value. Pure.

/** The units a person can read pressure in. Home Assistant's other pressure units (Pa, bar, cbar, psi) are converted but never offered for display. */
export type PressureUnit = 'hPa' | 'kPa' | 'inHg' | 'mmHg';
export const PRESSURE_UNITS: readonly PressureUnit[] = ['hPa', 'kPa', 'inHg', 'mmHg'];
/** "auto" shows the unit the chosen Home Assistant entity reports in. */
export type PressurePref = 'auto' | PressureUnit;
export const PRESSURE_PREFS: readonly PressurePref[] = ['auto', ...PRESSURE_UNITS];
export const isPressurePref = (v: unknown): v is PressurePref =>
  typeof v === 'string' && (PRESSURE_PREFS as readonly string[]).includes(v);

/** hPa in one of each unit Home Assistant uses for pressure (1 mmHg = 133.322387415 Pa, 1 inHg = 3386.38866667 Pa, 1 psi = 6894.757293168 Pa). Keys are lower case. */
const HPA_PER: Record<string, number> = {
  hpa: 1,
  mbar: 1,
  mb: 1,
  millibar: 1,
  millibars: 1,
  kpa: 10,
  pa: 0.01,
  bar: 1000,
  cbar: 10,
  mmhg: 1.33322387415,
  inhg: 33.8638866667,
  psi: 68.94757293168,
};
/** The unit a native one is shown as when the choice is "auto". */
const SHOWN_AS: Record<string, PressureUnit> = {
  hpa: 'hPa',
  mbar: 'hPa',
  mb: 'hPa',
  millibar: 'hPa',
  millibars: 'hPa',
  pa: 'hPa',
  bar: 'hPa',
  cbar: 'hPa',
  psi: 'hPa',
  kpa: 'kPa',
  mmhg: 'mmHg',
  inhg: 'inHg',
};
/** Units a barometer or weather station reports in. `bar` and `psi` are what pipes and tyres use, so a name alone never makes them atmospheric. */
export const ATMOSPHERIC_UNITS: readonly string[] = [
  'hpa',
  'mbar',
  'mb',
  'millibar',
  'millibars',
  'kpa',
  'pa',
  'mmhg',
  'inhg',
];

export const unitKey = (unit: unknown): string | undefined => {
  const k = typeof unit === 'string' ? unit.trim().toLowerCase() : '';
  return Object.hasOwn(HPA_PER, k) ? k : undefined;
};

/** The unit Home Assistant's text names (case-insensitive, "mbar" and "hPa" alike), or undefined when it is not a pressure unit. */
export const isPressureUnit = (unit: unknown): boolean => unitKey(unit) !== undefined;

/** A reading in hectopascals; undefined for a unit that is not a pressure unit or a value that is not a number. */
export function toHpa(value: number, unit: unknown): number | undefined {
  const k = unitKey(unit);
  return k && Number.isFinite(value) ? value * HPA_PER[k] : undefined;
}

export const fromHpa = (hpa: number, unit: PressureUnit): number =>
  hpa / HPA_PER[unit.toLowerCase()];

/** The unit to show: the choice, or for "auto" the entity's own unit (hPa when it has none Doshy knows). */
export function displayUnit(pref: PressurePref, native?: unknown): PressureUnit {
  if (pref !== 'auto') return pref;
  const k = unitKey(native);
  return (k && SHOWN_AS[k]) || 'hPa';
}

const DECIMALS: Record<PressureUnit, number> = { hPa: 0, kPa: 1, inHg: 2, mmHg: 0 };
const DELTA_DECIMALS: Record<PressureUnit, number> = { hPa: 1, kPa: 2, inHg: 2, mmHg: 1 };

/** "1013 hPa", "101.3 kPa", "29.92 inHg", "760 mmHg". */
export function formatPressure(hpa: number, pref: PressurePref = 'hPa', native?: unknown): string {
  const u = displayUnit(pref, native);
  return `${fromHpa(hpa, u).toFixed(DECIMALS[u])} ${u}`;
}

/** A change in pressure with its sign: "+1.2 hPa", "-0.04 inHg". */
export function formatChange(
  deltaHpa: number,
  pref: PressurePref = 'hPa',
  native?: unknown,
): string {
  const u = displayUnit(pref, native);
  const v = Number(fromHpa(deltaHpa, u).toFixed(DELTA_DECIMALS[u]));
  return `${v > 0 ? '+' : ''}${v.toFixed(DELTA_DECIMALS[u])} ${u}`;
}
