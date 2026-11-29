// The 3 hour pressure tendency in the Met Office's words and the Zambretti "what is the weather about to do" indication. Pure. Sources and the maths are in docs/pressure.md.
import { toHpa } from '@/core/lib/pressure-unit.utils';
import { inRange, STATION_RANGE } from './pressure.utils';

export type Sample = { t: number; hpa: number };
export type TendencyLabel =
  | 'steady'
  | 'rising slowly'
  | 'rising'
  | 'rising quickly'
  | 'rising very rapidly'
  | 'falling slowly'
  | 'falling'
  | 'falling quickly'
  | 'falling very rapidly';
export type Tendency = {
  /** Change over the last three hours in hPa: positive = rising. */
  deltaHpa3h: number;
  label: TendencyLabel;
  direction: 'rising' | 'falling' | 'steady';
  /** 0 steady, 1 slowly, 2 plain, 3 quickly, 4 very rapidly. */
  level: 0 | 1 | 2 | 3 | 4;
};

/**
 * The Met Office's and WMO's words for a three hour pressure change (Met Office "Marine forecasts glossary", "Pressure tendency in station reports"):
 * slowly 0.1 to 1.5 hPa, plain 1.6 to 3.5, quickly 3.6 to 6.0, very rapidly more than 6.0; less than 0.1 is steady. Station reports give tenths, so the change is
 * rounded to 0.1 first: 1.55 is "1.6", which closes the gaps between the published bands.
 */
const LABELS = {
  rising: ['rising slowly', 'rising', 'rising quickly', 'rising very rapidly'],
  falling: ['falling slowly', 'falling', 'falling quickly', 'falling very rapidly'],
} as const satisfies Record<'rising' | 'falling', readonly TendencyLabel[]>;

export function classifyTendency(deltaHpa3h: number): Tendency {
  const rounded = Math.round(Math.abs(deltaHpa3h) * 10) / 10;
  if (rounded < 0.1) return { deltaHpa3h, label: 'steady', direction: 'steady', level: 0 };
  const level = rounded <= 1.5 ? 1 : rounded <= 3.5 ? 2 : rounded <= 6 ? 3 : 4;
  const direction = deltaHpa3h > 0 ? 'rising' : 'falling';
  return { deltaHpa3h, label: LABELS[direction][level - 1], direction, level };
}

const HOUR_MS = 3_600_000;
const WINDOW_MS = 3 * HOUR_MS;
/** How much of the three hours may be missing at the start before there is no tendency (samples a few minutes late are normal). */
const START_SLACK_MS = 20 * 60_000;

/** The value of a sorted series at `t`: linear between the neighbours, the nearest end outside it. */
function valueAt(pts: readonly Sample[], t: number): number {
  if (t <= pts[0].t) return pts[0].hpa;
  const last = pts[pts.length - 1];
  if (t >= last.t) return last.hpa;
  let i = 1;
  while (pts[i].t < t) i++;
  const a = pts[i - 1];
  const b = pts[i];
  return a.hpa + ((b.hpa - a.hpa) * (t - a.t)) / (b.t - a.t);
}

/**
 * The tendency over the last three hours from irregular, possibly sparse samples (Home Assistant history only records changes). The window ends at `now` (default: the
 * newest sample) with the latest value held up to it; the start is read off by linear interpolation. Undefined when the samples do not reach back about three hours or
 * hold fewer than two plausible readings: a tendency is never guessed from less.
 */
export function trend3h(samples: readonly Sample[], now?: number): Tendency | undefined {
  const pts = samples
    .filter((s) => Number.isFinite(s.t) && Number.isFinite(s.hpa) && inRange(s.hpa, STATION_RANGE))
    .sort((a, b) => a.t - b.t);
  if (pts.length < 2) return undefined;
  const end = Math.max(now ?? -Infinity, pts[pts.length - 1].t);
  const start = end - WINDOW_MS;
  if (pts[0].t > start + START_SLACK_MS) return undefined;
  return classifyTendency(valueAt(pts, end) - valueAt(pts, start));
}

/** Pairs a history series (times in ms, values in the entity's unit) as hPa samples; values in a unit that is not a pressure unit give none. */
export function samplesFromSeries(
  t: readonly number[],
  v: readonly number[],
  unit: unknown,
): Sample[] {
  const out: Sample[] = [];
  for (let i = 0; i < Math.min(t.length, v.length); i++) {
    const hpa = toHpa(v[i], unit ?? 'hPa');
    if (hpa !== undefined) out.push({ t: t[i], hpa });
  }
  return out;
}

const ARROW: Record<Tendency['direction'], readonly [string, string, string]> = {
  steady: ['→', '→', '→'],
  rising: ['↗', '↑', '↑↑'],
  falling: ['↘', '↓', '↓↓'],
};
/** A short arrow for the chip: → steady, ↗ slowly, ↑ rising, ↑↑ quickly or faster (↘ ↓ ↓↓ for falling). */
export const tendencyArrow = (t: Tendency): string =>
  ARROW[t.direction][Math.max(0, Math.min(2, t.level - 1))];

/** "Rising slowly" for a sentence start. */
export const tendencyText = (t: Tendency): string =>
  t.label.charAt(0).toUpperCase() + t.label.slice(1);

// ---- Zambretti ----------------------------------------------------------------------------------------------------------------------------------

/** The 26 outcomes of the Negretti & Zambra forecaster's dial, in plain English (letters A to Z). */
const OUTCOMES: Record<string, string> = {
  A: 'Settled fine',
  B: 'Fine weather',
  C: 'Becoming fine',
  D: 'Fine, becoming less settled',
  E: 'Fine, possible showers',
  F: 'Fairly fine, improving',
  G: 'Fairly fine, possible showers early',
  H: 'Fairly fine, showery later',
  I: 'Showery early, improving',
  J: 'Changeable, mending',
  K: 'Fairly fine, showers likely',
  L: 'Rather unsettled, clearing later',
  M: 'Unsettled, probably improving',
  N: 'Showery, bright intervals',
  O: 'Showery, becoming more unsettled',
  P: 'Changeable, some rain',
  Q: 'Unsettled, short fine intervals',
  R: 'Unsettled, rain later',
  S: 'Unsettled, rain at times',
  T: 'Very unsettled, finer at times',
  U: 'Rain at times, worse later',
  V: 'Rain at times, becoming very unsettled',
  W: 'Rain at frequent intervals',
  X: 'Very unsettled, rain',
  Y: 'Stormy, possibly improving',
  Z: 'Stormy, much rain',
};
/** Forecast number to letter, one row per kind of tendency (Scott 2011, tables 1a to 1c; the SAS example numbers them 1 to 9, 10 to 19 and 20 to 32). */
const FALLING = 'ABDHORUVX';
const STEADY = 'ABEKNPSWXZ';
const RISING = 'ABCFGIJLMQTYZ';

/** Pressure steady = less than this change in three hours, rising or falling = at least this (the forecaster's own rule, 1.6 hPa in 3 h). */
export const ZAMBRETTI_STEADY_HPA = 1.6;

export type Zambretti = {
  /** The dial letter A (settled fine) to Z (stormy, much rain). */
  letter: string;
  /** The same in plain English. */
  text: string;
  /** Which of the three scales was read. */
  scale: 'falling' | 'steady' | 'rising';
  /** The pressure is outside the range that scale was calibrated for (falling 985 to 1050, steady 960 to 1033, rising 947 to 1030 hPa): the nearest end is shown. */
  extreme: boolean;
};

/** Winds from the south make it worse by up to 2 steps, from the east or west by 1, from the north 0 (the SAS example's rule for Scott's wind correction). */
function windSteps(fromDeg: number, hemisphere: 'north' | 'south'): number {
  const d = (((hemisphere === 'south' ? fromDeg + 180 : fromDeg) % 360) + 360) % 360;
  return d >= 135 && d <= 225 ? 2 : d >= 315 || d <= 45 ? 0 : 1;
}

export type ZambrettiOpts = {
  /** 1 to 12. */
  month: number;
  hemisphere?: 'north' | 'south';
  /** Where the wind comes from, degrees; leave out when unknown. */
  windFromDeg?: number;
};

/**
 * The classic Zambretti forecaster: sea-level pressure and its three hour change pick one of 26 short outcomes for the next few hours. Per scale, Z = 127 - 0.12 P
 * (falling), 144 - 0.13 P (steady) or 185 - 0.16 P (rising), rounded down, plus the wind steps, kept inside that scale's rows; a summer reading is one step kinder for a
 * rising and one step worse for a falling barometer (Scott's reading of the instrument). An indication for the next hours, not a forecast. Verified in zambretti.test.ts.
 */
export function zambretti(hpaSeaLevel: number, deltaHpa3h: number, o: ZambrettiOpts): Zambretti {
  const south = o.hemisphere === 'south';
  const scale =
    deltaHpa3h <= -ZAMBRETTI_STEADY_HPA
      ? 'falling'
      : deltaHpa3h >= ZAMBRETTI_STEADY_HPA
        ? 'rising'
        : 'steady';
  const summer = south ? o.month >= 10 || o.month <= 3 : o.month >= 4 && o.month <= 9;
  const row = scale === 'falling' ? FALLING : scale === 'steady' ? STEADY : RISING;
  const first = scale === 'falling' ? 1 : scale === 'steady' ? 10 : 20;
  const z =
    scale === 'falling'
      ? 127 - 0.12 * hpaSeaLevel
      : scale === 'steady'
        ? 144 - 0.13 * hpaSeaLevel
        : 185 - 0.16 * hpaSeaLevel;
  const season = summer ? (scale === 'falling' ? 1 : scale === 'rising' ? -1 : 0) : 0;
  const wind =
    o.windFromDeg === undefined || !Number.isFinite(o.windFromDeg)
      ? 0
      : windSteps(o.windFromDeg, south ? 'south' : 'north');
  const raw = Math.floor(z) + wind + season;
  const index = Math.min(row.length - 1, Math.max(0, raw - first));
  const letter = row[index];
  return { letter, text: OUTCOMES[letter], scale, extreme: raw - first !== index };
}

// ---- heuristics that feed other features -----------------------------------------------------------------------------------------------------

/** A falling barometer fast enough that a storm may be coming: at least "falling very rapidly" (more than 6 hPa in three hours). */
export const stormWarning = (t: Tendency | undefined): boolean =>
  !!t && t.direction === 'falling' && t.level >= 4;
