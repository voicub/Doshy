import { DIAL_ARC, dialAngle, dialFraction } from '@/features/lovelace/domain/look.adapter';

// The geometry and value maths of the climate dial: a 270 degree arc, values snapped to the thermostat's step, one handle or two (heat and cool), the path of the filled part,
// the +/- hold repeat. Angles and fractions come from the Look adapter's dial maths (the mobile thermostat uses the same). Pure.

export const DIAL_VIEWBOX = 240;
export const DIAL_CENTER = DIAL_VIEWBOX / 2;
export const DIAL_RADIUS = 96;
export const DIAL_SWEEP_DEG = (DIAL_ARC / 100) * 360;
export const DIAL_THROTTLE_MS = 350;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Decimals a step needs (0.5 -> 1, 0.1 -> 1, 1 -> 0, 0.25 -> 2), so snapped values carry no float dust. */
export const stepDecimals = (step: number): number => {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const s = String(step);
  return s.includes('.') ? Math.min(4, s.split('.')[1].length) : 0;
};

/** `value` on the grid min, min + step, ... and inside min..max. A bad step or range returns the value clamped. */
export function snapToStep(value: number, step: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return Number.isFinite(min) ? min : 0;
  if (!(max > min)) return min;
  if (!Number.isFinite(step) || step <= 0) return clamp(value, min, max);
  const snapped = min + Math.round((value - min) / step) * step;
  const top = min + Math.floor((max - min) / step + 1e-9) * step;
  return +clamp(snapped, min, top).toFixed(Math.max(stepDecimals(step), stepDecimals(min)));
}

/** The value under a dial fraction 0..1, snapped. */
export const valueAtFraction = (fraction: number, min: number, max: number, step: number): number =>
  snapToStep(min + clamp(fraction, 0, 1) * (max - min), step, min, max);

/** One step up or down from a value, snapped and kept inside min..max. */
export const bumpValue = (
  value: number,
  dir: 1 | -1,
  step: number,
  min: number,
  max: number,
): number => snapToStep(value + dir * (step > 0 ? step : 1), step, min, max);

export type Point = { x: number; y: number };

/** Where a dial fraction sits on a circle of `r` around (cx, cy). */
export function dialPoint(
  fraction: number,
  r = DIAL_RADIUS,
  cx = DIAL_CENTER,
  cy = DIAL_CENTER,
): Point {
  const a = (dialAngle(clamp(fraction, 0, 1)) * Math.PI) / 180;
  return { x: +(cx + r * Math.cos(a)).toFixed(2), y: +(cy + r * Math.sin(a)).toFixed(2) };
}

/** The SVG path of the dial between two fractions (clockwise); an empty or reversed range gives ''. */
export function dialArcPath(from: number, to: number, r = DIAL_RADIUS): string {
  const a = clamp(from, 0, 1);
  const b = clamp(to, 0, 1);
  if (!(b > a)) return '';
  const p0 = dialPoint(a, r);
  const p1 = dialPoint(b, r);
  const large = (b - a) * DIAL_SWEEP_DEG > 180 ? 1 : 0;
  return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
}

export type DialHandle = 'target' | 'low' | 'high';

export type DialValues = {
  min: number;
  max: number;
  target: number | null;
  low: number | null;
  high: number | null;
  current: number | null;
};

export type DialShape = {
  track: string;
  progress: string;
  handles: { which: DialHandle; x: number; y: number; fraction: number }[];
  marker: { x: number; y: number; angle: number } | null;
};

/** Everything the dial draws for some values: the track, the filled part, each handle and the marker of the current temperature. */
export function dialShape(v: DialValues): DialShape {
  const f = (x: number): number => dialFraction(x, v.min, v.max);
  const dual = v.low !== null && v.high !== null;
  const handles: DialShape['handles'] = [];
  let progress = '';
  if (dual) {
    const lo = f(v.low as number);
    const hi = f(v.high as number);
    progress = dialArcPath(lo, hi);
    handles.push(
      { which: 'low', fraction: lo, ...dialPoint(lo) },
      { which: 'high', fraction: hi, ...dialPoint(hi) },
    );
  } else if (v.target !== null) {
    const t = f(v.target);
    progress = dialArcPath(0, t);
    handles.push({ which: 'target', fraction: t, ...dialPoint(t) });
  }
  const cur = v.current === null ? null : f(v.current);
  return {
    track: dialArcPath(0, 1),
    progress,
    handles,
    marker: cur === null ? null : { ...dialPoint(cur), angle: dialAngle(cur) },
  };
}

/** Which of two handles a press at `fraction` should move: the nearer one (the lower one when equally near and the press is below the middle of the two). */
export function nearestHandle(fraction: number, low: number, high: number): 'low' | 'high' {
  const dl = Math.abs(fraction - low);
  const dh = Math.abs(fraction - high);
  if (dl === dh) return fraction <= low ? 'low' : 'high';
  return dl < dh ? 'low' : 'high';
}

/** Move one handle of a pair to `value` (snapped, inside min..max), keeping at least `gap` between them: the other handle never moves. */
export function moveHandle(
  which: 'low' | 'high',
  value: number,
  low: number,
  high: number,
  step: number,
  min: number,
  max: number,
  gap = step,
): { low: number; high: number } {
  const g = Math.max(0, gap);
  if (which === 'low') return { low: snapToStep(Math.min(value, high - g), step, min, max), high };
  return { low, high: snapToStep(Math.max(value, low + g), step, min, max) };
}

/** Milliseconds before the n-th repeat of a held +/- button (n = 0 is the wait before the first repeat): slow, then faster, then fast. */
export const HOLD_REPEAT_FIRST_MS = 420;
export const HOLD_REPEAT_FAST_MS = 70;
export function holdRepeatDelay(n: number): number {
  if (n <= 0) return HOLD_REPEAT_FIRST_MS;
  if (n < 4) return 180;
  if (n < 10) return 110;
  return HOLD_REPEAT_FAST_MS;
}
