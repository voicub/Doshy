import type { HAState } from '@/features/devices/domain/ha-state.model';

// The light orbs of the Lights and Rooms cards (docs/mobile.md): the colour of a glowing orb follows the real light, its glow its brightness, a vertical drag dims it.
// Pure: the component only draws these numbers and sends the result through the guarded actions store.

export type Rgb = [number, number, number];

/** What a light with no colour information glows like: a warm white. */
export const WARM_WHITE: Rgb = [255, 196, 120];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const byte = (v: number): number => Math.round(clamp(v, 0, 255));

/** The colour of black-body light at `kelvin` (1000..40000), the usual curve fit: what a warm or cool white bulb looks like. */
export function kelvinToRgb(kelvin: number): Rgb {
  const t = clamp(Number.isFinite(kelvin) ? kelvin : 3000, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g =
    t <= 66
      ? 99.4708025861 * Math.log(t) - 161.1195681661
      : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [byte(r), byte(g), byte(b)];
}

/** Hue 0..360 and saturation 0..100 (Home Assistant `hs_color`) as a fully bright colour. */
export function hsToRgb(h: number, s: number): Rgb {
  const hue = (((h % 360) + 360) % 360) / 60;
  const sat = clamp(s, 0, 100) / 100;
  const c = sat;
  const x = c * (1 - Math.abs((hue % 2) - 1));
  const [r, g, b] =
    hue < 1
      ? [c, x, 0]
      : hue < 2
        ? [x, c, 0]
        : hue < 3
          ? [0, c, x]
          : hue < 4
            ? [0, x, c]
            : hue < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = 1 - c;
  return [byte((r + m) * 255), byte((g + m) * 255), byte((b + m) * 255)];
}

const isTriple = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) &&
  v.length >= 3 &&
  v.slice(0, 3).every((n) => typeof n === 'number' && Number.isFinite(n));

/** The colour a light shines: its RGB, else its hue and saturation, else its colour temperature, else warm white. A light that is not coloured at all stays warm white. */
export function lightRgb(st?: HAState): Rgb {
  const a = st?.attributes;
  if (a?.rgb_color && isTriple(a.rgb_color))
    return [byte(a.rgb_color[0]), byte(a.rgb_color[1]), byte(a.rgb_color[2])];
  if (a?.hs_color && Array.isArray(a.hs_color) && a.hs_color.length >= 2)
    return hsToRgb(Number(a.hs_color[0]), Number(a.hs_color[1]));
  if (typeof a?.color_temp_kelvin === 'number') return kelvinToRgb(a.color_temp_kelvin);
  return WARM_WHITE;
}

/** The average of the colours (what a room of several lights glows like); no colours give warm white. */
export function mixRgb(colors: readonly Rgb[]): Rgb {
  if (!colors.length) return WARM_WHITE;
  const sum = colors.reduce<Rgb>((s, c) => [s[0] + c[0], s[1] + c[1], s[2] + c[2]], [0, 0, 0]);
  return [byte(sum[0] / colors.length), byte(sum[1] / colors.length), byte(sum[2] / colors.length)];
}

/** `r g b` for `rgb(var(--x) / .5)`. */
export const rgbVar = (c: Rgb): string => `${c[0]} ${c[1]} ${c[2]}`;

/** One light as an orb: lit or not, its colour, and how bright (0..1, 0 when off). */
export type Orb = { on: boolean; rgb: Rgb; level: number };

/** A lit light's brightness 1..100 (full when it reports none); kept here so the orb maths needs nothing from the dashboard view code. */
const litPct = (st?: HAState): number => {
  const b = st?.attributes.brightness;
  return typeof b === 'number' ? clamp(Math.round((b / 255) * 100), 1, 100) : 100;
};

export function orbOf(st?: HAState): Orb {
  const on = st?.state === 'on';
  return { on, rgb: lightRgb(st), level: on ? litPct(st) / 100 : 0 };
}

/** A room as an orb: lit when any of its lights is, the colour of the lit ones mixed, the brightness their average. */
export function roomOrb(states: readonly (HAState | undefined)[]): Orb {
  const lit = states.filter((s): s is HAState => s?.state === 'on');
  if (!lit.length) return { on: false, rgb: WARM_WHITE, level: 0 };
  const level = lit.reduce((s, l) => s + orbOf(l).level, 0) / lit.length;
  return { on: true, rgb: mixRgb(lit.map(lightRgb)), level };
}

/** The finger must travel this far (px) before a press becomes a drag, so a tap that wobbles still toggles. */
export const DRAG_SLOP = 8;
/** Dragging this far (px) takes the brightness from 0 to 100. */
export const DRAG_SPAN = 160;

/** The brightness (1..100) after dragging `dy` px up from `startPct` (up brightens, down dims). */
export const dragPct = (startPct: number, dy: number): number =>
  Math.round(clamp(startPct - (dy / DRAG_SPAN) * 100, 1, 100));

/** What a pointer press turns out to be: a tap, a drag (it moved) or a long press (it rested). */
export type PressKind = 'tap' | 'drag' | 'long';
export const LONG_PRESS_MS = 500;
export function pressKind(heldMs: number, travelPx: number): PressKind {
  if (travelPx >= DRAG_SLOP) return 'drag';
  return heldMs >= LONG_PRESS_MS ? 'long' : 'tap';
}
