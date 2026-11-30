import { attrText, isGone, numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// A Home Assistant `climate` entity (and an optional `humidifier`) read into what the dial card needs: range, step, targets (one or a heat and cool pair), the mode and what the
// device is doing, the lists of presets and fan modes, humidity. Plus the colours and icons of the modes. Pure; a missing or broken entity gives a model that says so.

export type ClimateModel = {
  unavailable: boolean;
  off: boolean;
  unit: string;
  min: number;
  max: number;
  step: number;
  current: number | null;
  target: number | null;
  low: number | null;
  high: number | null;
  /** the device holds a heat and a cool setpoint (two handles) */ dual: boolean;
  /** the dial has something to set */ adjustable: boolean;
  mode: string;
  action: string;
  modes: string[];
  presets: string[];
  preset: string;
  fanModes: string[];
  fan: string;
  humidity: number | null;
};

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

export function climateModel(st: HassEntity | undefined, fallbackUnit = '°C'): ClimateModel {
  const unit = attrText(st, 'temperature_unit') ?? fallbackUnit;
  const f = /f/i.test(unit);
  const min = numberOf(st, 'min_temp') ?? (f ? 45 : 7);
  const maxRaw = numberOf(st, 'max_temp') ?? (f ? 95 : 35);
  const low = numberOf(st, 'target_temp_low');
  const high = numberOf(st, 'target_temp_high');
  const target = numberOf(st, 'temperature');
  const dual = low !== null && high !== null && (st?.state === 'heat_cool' || target === null);
  const mode = st?.state ?? 'unavailable';
  const unavailable = isGone(st);
  return {
    unavailable,
    off: mode === 'off',
    unit,
    min,
    max: maxRaw > min ? maxRaw : min + 1,
    step: numberOf(st, 'target_temp_step') ?? (f ? 1 : 0.5),
    current: numberOf(st, 'current_temperature'),
    target: dual ? null : target,
    low: dual ? low : null,
    high: dual ? high : null,
    dual,
    adjustable: !unavailable && mode !== 'off' && (dual || target !== null),
    mode,
    action: attrText(st, 'hvac_action') ?? '',
    modes: list(st?.attributes.hvac_modes),
    presets: list(st?.attributes.preset_modes),
    preset: attrText(st, 'preset_mode') ?? '',
    fanModes: list(st?.attributes.fan_modes),
    fan: attrText(st, 'fan_mode') ?? '',
    humidity: numberOf(st, 'current_humidity'),
  };
}

export type Humidifier = {
  target: number | null;
  current: number | null;
  min: number;
  max: number;
  on: boolean;
};

/** A `humidifier` entity: its target and current humidity, range, and whether it runs. */
export function humidifierModel(st: HassEntity | undefined): Humidifier {
  const min = numberOf(st, 'min_humidity') ?? 0;
  const max = numberOf(st, 'max_humidity') ?? 100;
  return {
    target: numberOf(st, 'humidity'),
    current: numberOf(st, 'current_humidity'),
    min,
    max: max > min ? max : min + 1,
    on: st?.state === 'on',
  };
}

export const HUMIDITY_STEP = 5;

export const HVAC_COLORS: Record<string, string> = {
  heat: '#ff8a3d',
  cool: '#4aa8ff',
  dry: '#6fd6c4',
  fan_only: '#9bb0c8',
  heat_cool: '#b58cff',
  auto: '#b58cff',
};
const ACTION_COLORS: Record<string, string> = {
  heating: '#ff8a3d',
  cooling: '#4aa8ff',
  drying: '#6fd6c4',
  fan: '#9bb0c8',
};
/** The heat and cool colours of a pair of handles. */
export const HEAT_COLOR = '#ff8a3d';
export const COOL_COLOR = '#4aa8ff';

export type HvacTone = {
  /** a CSS colour, or null for the card accent */ color: string | null;
  /** the device is heating, cooling... right now: the aura glows */ active: boolean;
  /** what it is doing in words */ label: string;
};

const titleCase = (t: string): string =>
  t.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
export const modeLabel = (mode: string): string =>
  mode === 'heat_cool' ? 'Heat / cool' : mode === 'fan_only' ? 'Fan' : titleCase(mode);

/** The colour of the dial and aura: what the device does now (heating, cooling), else its mode, none when off. */
export function hvacTone(
  m: Pick<ClimateModel, 'mode' | 'action' | 'unavailable' | 'off'>,
): HvacTone {
  if (m.unavailable) return { color: null, active: false, label: 'Unavailable' };
  if (m.off) return { color: null, active: false, label: 'Off' };
  const actionColor = ACTION_COLORS[m.action];
  if (actionColor) return { color: actionColor, active: true, label: titleCase(m.action) };
  const idle = m.action === 'idle' ? 'Idle' : modeLabel(m.mode);
  return { color: HVAC_COLORS[m.mode] ?? null, active: false, label: idle };
}

export const MODE_ICONS: Record<string, string> = {
  off: 'mdi:power',
  heat: 'mdi:fire',
  cool: 'mdi:snowflake',
  heat_cool: 'mdi:sun-snowflake-variant',
  auto: 'mdi:thermostat-auto',
  dry: 'mdi:water-percent',
  fan_only: 'mdi:fan',
};
export const modeIcon = (mode: string): string => MODE_ICONS[mode] ?? 'mdi:thermostat';

/** The text of a temperature: one decimal only when the step has one (`21.5`, `21`), with the degree sign. `exact` (a reading, not a setpoint) keeps the decimal the value has, whatever the step. */
export function tempText(v: number | null, step: number, exact = false): string {
  if (v === null || !Number.isFinite(v)) return '--';
  const dec = exact ? (Number.isInteger(v) ? 0 : 1) : Number.isInteger(step) ? 0 : 1;
  return `${v.toFixed(dec)}°`;
}

const finite = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

/** The model with the card's own `min_temp`, `max_temp` and `step` over the thermostat's (a range that does not open up, or a step of 0 or less, is ignored). */
export function withLimits(
  m: ClimateModel,
  own: { min_temp?: unknown; max_temp?: unknown; step?: unknown },
): ClimateModel {
  const min = finite(own.min_temp) ?? m.min;
  const max = finite(own.max_temp) ?? m.max;
  const step = finite(own.step);
  return { ...m, min, max: max > min ? max : m.max, step: step && step > 0 ? step : m.step };
}

/** Has the thermostat reported the setpoint that was just sent (within half a step)? Values not sent are not compared. */
export function setpointReported(
  m: Pick<ClimateModel, 'step' | 'target' | 'low' | 'high'>,
  sent: { target?: number; low?: number; high?: number },
): boolean {
  const near = (a: number | undefined, b: number | null): boolean =>
    a === undefined || (b !== null && Math.abs(a - b) < m.step / 2);
  return near(sent.target, m.target) && near(sent.low, m.low) && near(sent.high, m.high);
}
