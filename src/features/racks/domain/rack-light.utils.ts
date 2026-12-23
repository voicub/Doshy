// The LED strip inside a rack, linked to a Home Assistant light: the state it reads, the colour it shows, the boxes it is drawn with and the light Doshy suggests for a
// rack. Pure; the 3D side is presentation/rack-light-mesh.tsx. A strip is never a real light: it is thin emissive boxes (one merged mesh) and a flat additive halo.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { hexToRgb, kelvinToRgb, type RGB } from '@/features/devices/domain/light.utils';
import type { States } from './rack-reading.utils';
import {
  MINI_RAIL_M,
  RACK_LIGHT_STYLES,
  RAIL_OPENING_M,
  U_M,
  type RackLight,
  type RackLightStyle,
  type RackMeta,
  type RackSpec,
} from './rack.model';

/** What the strip shows when the entity gives no colour of its own: a warm white. */
export const DEFAULT_STRIP_COLOR = '#ffc78f';
export const DEFAULT_STRIP_STYLE: RackLightStyle = 'perimeter';
/** The strip is a 5 mm square section. */
export const STRIP_T = 0.005;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export type LightKind = 'on' | 'off' | 'unavailable';
export type LightReading = {
  state: LightKind;
  /** 0..1 (1 when the entity reports none, or is a switch). */
  brightness: number;
  rgb?: RGB;
  kelvin?: number;
  effect?: string;
};

const MIRED = 1_000_000;
/** Effects that do not move: WLED calls a plain colour `Solid`, others `none`. */
const STILL_EFFECTS = ['none', 'solid'];
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
const isTriple = (v: unknown): v is RGB =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/**
 * The light's state as the strip needs it. No entity at all (a strip set only by style and colour, or what a guest sees) reads as `on` at full brightness; an entity Home
 * Assistant does not know, or that says unavailable or unknown, is `unavailable`.
 */
export function lightStateOf(entityId: string | undefined, states: States): LightReading {
  if (!entityId) return { state: 'on', brightness: 1 };
  const st: HAState | undefined = states[entityId];
  if (!st || st.state === 'unavailable' || st.state === 'unknown')
    return { state: 'unavailable', brightness: 0 };
  if (st.state !== 'on') return { state: 'off', brightness: 0 };
  const a = st.attributes;
  const brightness =
    typeof a.brightness === 'number' && Number.isFinite(a.brightness)
      ? Math.min(1, Math.max(0, a.brightness / 255))
      : 1;
  const kelvin =
    typeof a.color_temp_kelvin === 'number' && a.color_temp_kelvin > 0
      ? a.color_temp_kelvin
      : typeof a.color_temp === 'number' && a.color_temp > 0
        ? Math.round(MIRED / a.color_temp)
        : undefined;
  return {
    state: 'on',
    brightness,
    ...(isTriple(a.rgb_color)
      ? { rgb: [byte(a.rgb_color[0]), byte(a.rgb_color[1]), byte(a.rgb_color[2])] as RGB }
      : {}),
    ...(kelvin ? { kelvin } : {}),
    ...(typeof a.effect === 'string' && a.effect && !STILL_EFFECTS.includes(a.effect.toLowerCase())
      ? { effect: a.effect }
      : {}),
  };
}

/** Below this a lit strip is still visible: a light at 1 % is not a dark rack. */
const MIN_INTENSITY = 0.12;
const UNAVAILABLE_RGB: RGB = [120, 120, 124];
const UNAVAILABLE_INTENSITY = 0.25;

/** The colour (0..255) and strength (0..1) the strip is drawn with. Off is dark, unavailable a dim grey, on the light's own colour (rgb, else colour temperature, else the fallback). */
export function stripColor(
  light: LightReading,
  fallback: string = DEFAULT_STRIP_COLOR,
): { rgb: RGB; intensity: number } {
  if (light.state === 'off') return { rgb: [0, 0, 0], intensity: 0 };
  if (light.state === 'unavailable')
    return { rgb: UNAVAILABLE_RGB, intensity: UNAVAILABLE_INTENSITY };
  const rgb =
    light.rgb ??
    (light.kelvin
      ? kelvinToRgb(light.kelvin)
      : hexToRgb(HEX_COLOR.test(fallback) ? fallback : DEFAULT_STRIP_COLOR));
  return { rgb, intensity: Math.max(MIN_INTENSITY, light.brightness) };
}

/** Whether a rack has a strip at all: a linked entity, or a style or colour of its own. */
export const hasStrip = (light: RackLight | undefined): light is RackLight =>
  !!light && !!(light.entity || light.style || light.color);

/** One strip box in the rack frame: centre and full size, metres. */
export type StripBox = { c: [number, number, number]; s: [number, number, number] };

/**
 * The boxes of a strip in the rack frame (centre 0, front +z, y above the rack's own floor). Front rails run on the front plane beside the equipment's ears (x = half the
 * rail opening: 0.2413 for a 19 inch rack, 0.127 for a 10 inch one), set a hair in front of the faceplates. Perimeter = four vertical rails (front and back) and the top
 * and bottom front edges; top = the top edge front and back; all = both.
 */
export function stripSegments(spec: RackSpec, style: RackLightStyle): StripBox[] {
  const half = (spec.width === '10' ? MINI_RAIL_M : RAIL_OPENING_M) / 2;
  const h = spec.u * U_M;
  const zf = spec.front + STRIP_T / 2;
  const zr = spec.front - spec.depth - STRIP_T / 2;
  const yMid = spec.base + h / 2;
  const yTop = spec.base + h - STRIP_T / 2;
  const yBot = spec.base + STRIP_T / 2;
  const vert = (x: number, z: number): StripBox => ({ c: [x, yMid, z], s: [STRIP_T, h, STRIP_T] });
  const bar = (y: number, z: number): StripBox => ({
    c: [0, y, z],
    s: [half * 2 - STRIP_T, STRIP_T, STRIP_T],
  });
  const front = [vert(-half, zf), vert(half, zf)];
  const perimeter = [...front, vert(-half, zr), vert(half, zr), bar(yTop, zf), bar(yBot, zf)];
  if (style === 'front-rails') return front;
  if (style === 'perimeter') return perimeter;
  const top = [bar(yTop, zf), bar(yTop, zr)];
  if (style === 'top') return top;
  return [...perimeter, top[1], bar(yBot, zr)];
}

/** The light entity candidates the suggestion looks at (what Home Assistant knows of an entity). */
export type LightCandidate = { entity_id: string; name?: string; area?: string };

const norm = (s: string | undefined): string =>
  ` ${(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/** Phrases that name a rack's LED strip, best first. The rack's own label is worth the most and is added at run time. */
export const LIGHT_PHRASES: readonly { phrase: string; score: number }[] = [
  { phrase: 'rack led', score: 50 },
  { phrase: 'server rack light', score: 50 },
  { phrase: 'rack light', score: 45 },
  { phrase: 'rack strip', score: 45 },
  { phrase: 'homelab strip', score: 45 },
  { phrase: 'homelab led', score: 40 },
  { phrase: 'homelab light', score: 35 },
  { phrase: 'server led', score: 35 },
  { phrase: 'cabinet led', score: 35 },
  { phrase: 'cabinet light', score: 30 },
];
const LABEL_SCORE = 40;
const AREA_SCORE = 10;

/** The `light.*` Doshy would offer for a rack, or null: its name, id or area says rack led, server rack light, homelab strip, or the rack's own label. Never a switch. */
export function suggestLightEntity(
  rack: { name?: string; area?: string },
  entities: readonly LightCandidate[],
): { entity_id: string; score: number } | null {
  const label = norm(rack.name);
  const rackArea = norm(rack.area);
  let best: { entity_id: string; score: number } | null = null;
  for (const e of entities) {
    if (domainOf(e.entity_id) !== 'light') continue;
    const text = norm(`${e.name ?? ''} ${e.entity_id.slice('light.'.length)}`);
    let hit = 0;
    for (const { phrase, score } of LIGHT_PHRASES)
      if (text.includes(` ${phrase} `)) hit = Math.max(hit, score);
    if (label.trim().length >= 3 && text.includes(label)) hit = Math.max(hit, LABEL_SCORE);
    if (!hit) continue;
    const area = norm(e.area);
    const score = hit + (rackArea.trim() !== '' && area === rackArea ? AREA_SCORE : 0);
    if (!best || score > best.score || (score === best.score && e.entity_id < best.entity_id))
      best = { entity_id: e.entity_id, score };
  }
  return best;
}

/** The strip without its entity (a copy, a guest link) as the item fields to spread in: `{ rack: { light } }` with style and colour only, or `{}` when it has neither. */
export function lightLook(light: RackLight | undefined): { rack?: RackMeta } {
  const look: RackLight = {
    ...(RACK_LIGHT_STYLES.includes(light?.style as RackLightStyle) ? { style: light?.style } : {}),
    ...(typeof light?.color === 'string' && HEX_COLOR.test(light.color)
      ? { color: light.color.toLowerCase() }
      : {}),
  };
  return Object.keys(look).length ? { rack: { light: look } } : {};
}
