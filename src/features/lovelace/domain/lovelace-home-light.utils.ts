import { hsToRgb, kelvinToRgb, type Rgb } from '@/features/lovelace/domain/look.adapter';
import {
  domainOf,
  isOn,
  nameOf,
  numberOf,
  supportsBrightness,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  compareNames,
  stableSort,
  type RowConfig,
} from '@/features/lovelace/domain/lovelace-home-rows.utils';

// What the Lights card and the orbs of the Room card compute: dimming maths, what a light can do (dim, colour, colour temperature), the colour temperature slider, the colour
// wheel and palette, counts, sorting and the room master switch. Pure.

export const DIM_THROTTLE_MS = 180;
export const KEY_STEP_PCT = 5;
/** How far a horizontal drag has to go (px) to take the brightness from 0 to 100 when the row is narrower than this. */
export const DIM_MIN_SPAN = 120;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Brightness 1..100 after dragging `dx` px to the right over `span` px (the width of the row or tile) from `startPct`. */
export const dragPctX = (startPct: number, dx: number, span: number): number =>
  Math.round(clamp(startPct + (dx / Math.max(DIM_MIN_SPAN, span)) * 100, 1, 100));

/** The next brightness for an arrow key: `dir` +1 or -1, 1..100. */
export const stepPct = (pct: number, dir: 1 | -1, step = KEY_STEP_PCT): number =>
  Math.round(clamp(pct + dir * step, 1, 100));

/** 0..100 from a light's `brightness`, null when it is off or does not say. */
export function pctOf(st: HassEntity | undefined): number | null {
  if (st?.state !== 'on') return null;
  const b = numberOf(st, 'brightness');
  return b === null ? null : Math.round(clamp(b, 0, 255) / 2.55);
}

/** How strongly an orb glows: a faint glow for the dimmest light, full for 100. 0 when off. */
export const glowLevel = (on: boolean, pct: number | null): number =>
  on ? +(0.22 + 0.78 * (clamp(pct ?? 100, 0, 100) / 100)).toFixed(3) : 0;

const modes = (st: HassEntity | undefined): string[] =>
  Array.isArray(st?.attributes.supported_color_modes)
    ? (st.attributes.supported_color_modes as unknown[]).map(String)
    : [];
const COLOR_MODES = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];

export const canDim = (st: HassEntity | undefined): boolean =>
  !!st && domainOf(st.entity_id) === 'light' && supportsBrightness(st);
export const canColor = (st: HassEntity | undefined): boolean =>
  modes(st).some((m) => COLOR_MODES.includes(m));
export const canTemp = (st: HassEntity | undefined): boolean =>
  modes(st).some((m) => m === 'color_temp');

export const DEFAULT_KELVIN_RANGE: readonly [number, number] = [2000, 6500];

/** The warmest and coolest colour temperature (Kelvin) a light offers; a missing or upside down range falls back to 2000..6500. */
export function kelvinRange(st: HassEntity | undefined): [number, number] {
  const lo = numberOf(st, 'min_color_temp_kelvin');
  const hi = numberOf(st, 'max_color_temp_kelvin');
  return lo !== null && hi !== null && lo > 0 && hi > lo
    ? [lo, hi]
    : [DEFAULT_KELVIN_RANGE[0], DEFAULT_KELVIN_RANGE[1]];
}

/** The colour temperature of a light in Kelvin (from Kelvin, else mireds), or null. */
export function currentKelvin(st: HassEntity | undefined): number | null {
  const k = numberOf(st, 'color_temp_kelvin');
  if (k !== null && k > 0) return k;
  const m = numberOf(st, 'color_temp');
  return m !== null && m > 0 ? Math.round(1e6 / m) : null;
}

/** Slider position 0..1 (warm to cool) of a Kelvin value, spaced like mireds so equal moves look like equal steps in colour. */
export function kelvinToSlider(kelvin: number, min: number, max: number): number {
  if (!Number.isFinite(kelvin) || !(max > min) || min <= 0) return 0;
  const miredMin = 1e6 / max;
  const miredMax = 1e6 / min;
  return clamp((miredMax - 1e6 / clamp(kelvin, min, max)) / (miredMax - miredMin), 0, 1);
}

/** The Kelvin value (rounded to 10) of a slider position 0..1: the inverse of `kelvinToSlider`. */
export function sliderToKelvin(position: number, min: number, max: number): number {
  if (!(max > min) || min <= 0) return Math.round(min / 10) * 10;
  const miredMin = 1e6 / max;
  const miredMax = 1e6 / min;
  const mired =
    miredMax - clamp(Number.isFinite(position) ? position : 0, 0, 1) * (miredMax - miredMin);
  return clamp(Math.round(1e6 / mired / 10) * 10, min, max);
}

/** Hue (0..360) and saturation (0..100) of a point on a colour wheel of `radius` centred on (cx, cy): hue clockwise from the top, saturation from the centre. */
export function wheelColorAt(
  cx: number,
  cy: number,
  x: number,
  y: number,
  radius: number,
): { h: number; s: number } {
  const deg = (Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI;
  const h = Math.round(((deg % 360) + 360) % 360) % 360;
  const s = radius > 0 ? Math.round(clamp(Math.hypot(x - cx, y - cy) / radius, 0, 1) * 100) : 0;
  return { h, s };
}

/** Where the thumb of a colour wheel sits for a hue and saturation: pixels from the centre. The inverse of `wheelColorAt`. */
export function wheelThumb(h: number, s: number, radius: number): { x: number; y: number } {
  const a = (h * Math.PI) / 180;
  const r = (clamp(s, 0, 100) / 100) * radius;
  return { x: +(r * Math.sin(a)).toFixed(2), y: +(-r * Math.cos(a)).toFixed(2) };
}

/** The hue and saturation of the light's own colour, for placing the wheel thumb. White light sits at the centre. */
export function currentHs(st: HassEntity | undefined): { h: number; s: number } | null {
  const hs = st?.attributes.hs_color;
  if (
    Array.isArray(hs) &&
    hs.length >= 2 &&
    Number.isFinite(Number(hs[0])) &&
    Number.isFinite(Number(hs[1]))
  )
    return { h: Number(hs[0]), s: Number(hs[1]) };
  return null;
}

export type PaletteChip = { id: string; label: string; css: string; data: Record<string, unknown> };

const WHITES: readonly { label: string; kelvin: number }[] = [
  { label: 'Candle', kelvin: 2200 },
  { label: 'Warm white', kelvin: 2700 },
  { label: 'Neutral white', kelvin: 4000 },
  { label: 'Cool white', kelvin: 6000 },
];
const COLORS: readonly { label: string; h: number; s: number }[] = [
  { label: 'Red', h: 0, s: 100 },
  { label: 'Orange', h: 28, s: 100 },
  { label: 'Yellow', h: 52, s: 100 },
  { label: 'Green', h: 130, s: 100 },
  { label: 'Cyan', h: 185, s: 100 },
  { label: 'Blue', h: 225, s: 100 },
  { label: 'Purple', h: 275, s: 90 },
  { label: 'Pink', h: 320, s: 90 },
];
const css = (c: Rgb): string => `rgb(${c[0]} ${c[1]} ${c[2]})`;

/** The palette chips a light can use: whites it can reach (as colour temperature, else as RGB) and, when it does colour, the colours. */
export function paletteFor(st: HassEntity | undefined): PaletteChip[] {
  const out: PaletteChip[] = [];
  const temp = canTemp(st);
  const color = canColor(st);
  const [lo, hi] = kelvinRange(st);
  for (const w of WHITES) {
    if (temp && (w.kelvin < lo || w.kelvin > hi)) continue;
    if (!temp && !color) continue;
    out.push({
      id: `k${w.kelvin}`,
      label: w.label,
      css: css(kelvinToRgb(w.kelvin)),
      data: temp ? { color_temp_kelvin: w.kelvin } : { rgb_color: kelvinToRgb(w.kelvin) },
    });
  }
  if (color)
    for (const c of COLORS)
      out.push({
        id: `h${c.h}`,
        label: c.label,
        css: css(hsToRgb(c.h, c.s)),
        data: { hs_color: [c.h, c.s] },
      });
  return out;
}

/** `#17171c` on a bright colour, white on a dark one: what to draw on top of an orb. */
export function readableInk(c: Rgb): string {
  const lin = (v: number): number =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
  const lum = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  return lum > 0.4 ? '#17171c' : '#ffffff';
}

// ---- counts, sorting, master ---------------------------------------------------------------------------------------------------------

export type LightCount = { on: number; total: number; unavailable: number };

export function countOn(states: HassStates, ids: readonly string[]): LightCount {
  let on = 0;
  let unavailable = 0;
  for (const id of ids) {
    const st = states[id];
    if (!st || st.state === 'unavailable') unavailable++;
    else if (isOn(st)) on++;
  }
  return { on, total: ids.length, unavailable };
}

/** `3 of 5 on`; one light says `On` or `Off`; no lights say nothing. */
export function countText(c: LightCount): string {
  if (c.total === 0) return '';
  if (c.total === 1) return c.on ? 'On' : 'Off';
  return `${c.on} of ${c.total} on`;
}

export type MasterPlan = { service: 'turn_on' | 'turn_off'; entities: string[] };

/** The room switch: any light on means turn them all off, else turn them all on. Unavailable lights are left out. */
export function masterPlan(states: HassStates, ids: readonly string[]): MasterPlan {
  const usable = ids.filter((id) => states[id] && states[id].state !== 'unavailable');
  return {
    service: usable.some((id) => isOn(states[id])) ? 'turn_off' : 'turn_on',
    entities: usable,
  };
}

export const LIGHT_SORTS = ['none', 'on_first', 'name', 'brightness'] as const;
export type LightSort = (typeof LIGHT_SORTS)[number];

/** Rows in the order asked for: as configured, lit ones first (config order inside each group), by name, or brightest first (off last). The sort is stable. */
export function sortLights(
  rows: readonly RowConfig[],
  states: HassStates,
  mode: LightSort | undefined,
): RowConfig[] {
  const label = (r: RowConfig): string => r.name ?? nameOf(states[r.entity], r.entity);
  const level = (r: RowConfig): number =>
    isOn(states[r.entity]) ? (pctOf(states[r.entity]) ?? 100) : -1;
  switch (mode) {
    case 'on_first':
      return stableSort(
        rows,
        (a, b) => Number(isOn(states[b.entity])) - Number(isOn(states[a.entity])),
      );
    case 'name':
      return stableSort(rows, (a, b) => compareNames(label(a), label(b)));
    case 'brightness':
      return stableSort(rows, (a, b) => level(b) - level(a) || compareNames(label(a), label(b)));
    default:
      return [...rows];
  }
}
