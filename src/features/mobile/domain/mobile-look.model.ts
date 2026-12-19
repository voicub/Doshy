import { isRecord } from '@/core/utils/guards.utils';

/**
 * The Look of a mobile dashboard (docs/mobile.md, "Look"): colours, background, card style, shape, type, effects, icons, navigation and hero, as plain bounded JSON.
 * A stored look is a preset id plus SPARSE overrides: only what a person changed is kept, everything else comes from the preset (`resolveLook`). A dashboard saved before
 * looks existed has no `look` and resolves to the default preset, so it is modernised without being edited. This module is the one definition of what a look may hold
 * (the ranges below are shared with the configurator's sliders); `cleanLook` is the one door every read, request and pasted text goes through. Pure.
 */

export const LOOK_PRESET_IDS = [
  'aurora',
  'cyber-neon',
  'synthwave',
  'holo-glass',
  'midnight-ink',
  'paper-light',
  'brutalist',
  'terminal-green',
  'sunset-mesh',
  'mono-minimal',
  'candy-pop',
  'classic',
  'atelier',
] as const;
export type LookPresetId = (typeof LOOK_PRESET_IDS)[number];
export const DEFAULT_LOOK_ID: LookPresetId = 'aurora';
export const isLookPresetId = (v: unknown): v is LookPresetId =>
  typeof v === 'string' && (LOOK_PRESET_IDS as readonly string[]).includes(v);

export const BACKGROUND_KINDS = [
  'solid',
  'gradient',
  'mesh',
  'aurora',
  'grid',
  'noise',
  'stars',
  'weather',
  'photo',
] as const;
export const CARD_STYLES = [
  'glass',
  'solid',
  'outline',
  'neon',
  'neumorph',
  'brutal',
  'paper',
  'holo',
] as const;
export const CORNERS = ['round', 'squircle', 'cut', 'pill'] as const;
export const FONT_FAMILIES = ['system', 'geist', 'mono', 'serif', 'rounded', 'condensed'] as const;
export const NUMERALS = ['normal', 'mono', 'tabular'] as const;
export const ICON_STYLES = ['duotone', 'bold', 'light', 'fill'] as const;
export const NAV_KINDS = ['bar', 'dock', 'pill', 'rail', 'top'] as const;
export const NAV_POSITIONS = ['bottom', 'top'] as const;
export const HERO_STYLES = ['big', 'compact', 'none', 'glass'] as const;

export type BackgroundKind = (typeof BACKGROUND_KINDS)[number];
export type CardStyle = (typeof CARD_STYLES)[number];
export type Corners = (typeof CORNERS)[number];
export type FontFamily = (typeof FONT_FAMILIES)[number];
export type Numerals = (typeof NUMERALS)[number];
export type IconStyle = (typeof ICON_STYLES)[number];
export type NavKind = (typeof NAV_KINDS)[number];
export type NavPosition = (typeof NAV_POSITIONS)[number];
export type HeroStyle = (typeof HERO_STYLES)[number];

/** Colours are `#rrggbb`. bg1..bg3 are the page background stops, `ink` is the text on an accent-filled button. */
export type LookPalette = {
  bg1: string;
  bg2: string;
  bg3: string;
  accent: string;
  accent2: string;
  text: string;
  ink: string;
};
export type LookBackground = {
  kind: BackgroundKind;
  /** degrees */ angle: number;
  /** 0 = still, 100 = fastest drift */ speed: number;
  /** 0..100 */ intensity: number;
  /** picks the layout of blobs / stars, any whole number */ seed: number;
};
export type LookCard = {
  style: CardStyle;
  /** px of backdrop blur (glass / holo) */ blur: number;
  /** px */ border: number;
  /** 0..100 */ shadow: number;
  /** 0..100: how strongly the card surface is lifted from the page */ tint: number;
};
export type LookShape = { /** px */ radius: number; corners: Corners };
export type LookType = {
  family: FontFamily;
  /** 0.85..1.25 */ scale: number;
  /** 400..800 */ weight: number;
  numerals: Numerals;
};
export type LookFx = {
  glow: number;
  grain: number;
  scanlines: boolean;
  parallax: boolean;
  cursorLight: boolean;
};
export type LookIcons = { style: IconStyle; /** 0.8..1.4 */ size: number };
export type LookNav = { kind: NavKind; labels: boolean; position: NavPosition };
export type LookHero = { style: HeroStyle; greeting: boolean };

/** Everything a look decides, every field present: what a preset defines and what `resolveLook` returns (plus the photo). */
export type LookSpec = {
  palette: LookPalette;
  background: LookBackground;
  card: LookCard;
  shape: LookShape;
  type: LookType;
  fx: LookFx;
  icons: LookIcons;
  nav: LookNav;
  hero: LookHero;
};
export type LookSection = keyof LookSpec;

/** What is saved in `MobileDashboard.look`: the preset and the parts a person changed. */
export type MobileLook = { preset: LookPresetId } & {
  [S in LookSection]?: Partial<LookSpec[S]>;
} & {
  /** a resource id (kind `image`) used by the `photo` background */
  photo?: { id: string };
};

/** A card's own small override of the dashboard look. */
export type CardLook = {
  style?: CardStyle;
  /** 0..100 */ tint?: number;
  /** `#rrggbb`; the viewer nudges it until it is readable on the card */ accent?: string;
  /** 0..100 */ glow?: number;
  /** px */ radius?: number;
};

// ---- the one table of allowed values (the configurator reads the same ranges) --------------------------------------------------------

type Field =
  | { t: 'enum'; values: readonly string[] }
  | { t: 'num'; lo: number; hi: number; step: number }
  | { t: 'bool' }
  | { t: 'hex' };
const en = (values: readonly string[]): Field => ({ t: 'enum', values });
const nm = (lo: number, hi: number, step = 1): Field => ({ t: 'num', lo, hi, step });
const BOOL: Field = { t: 'bool' };
const HEX: Field = { t: 'hex' };

export const LOOK_FIELDS: { [S in LookSection]: { [F in keyof LookSpec[S]]: Field } } = {
  palette: { bg1: HEX, bg2: HEX, bg3: HEX, accent: HEX, accent2: HEX, text: HEX, ink: HEX },
  background: {
    kind: en(BACKGROUND_KINDS),
    angle: nm(0, 360),
    speed: nm(0, 100),
    intensity: nm(0, 100),
    seed: nm(0, 999999),
  },
  card: {
    style: en(CARD_STYLES),
    blur: nm(0, 40),
    border: nm(0, 4),
    shadow: nm(0, 100),
    tint: nm(0, 100),
  },
  shape: { radius: nm(0, 40), corners: en(CORNERS) },
  type: {
    family: en(FONT_FAMILIES),
    scale: nm(0.85, 1.25, 0.01),
    weight: nm(400, 800, 50),
    numerals: en(NUMERALS),
  },
  fx: { glow: nm(0, 100), grain: nm(0, 100), scanlines: BOOL, parallax: BOOL, cursorLight: BOOL },
  icons: { style: en(ICON_STYLES), size: nm(0.8, 1.4, 0.05) },
  nav: { kind: en(NAV_KINDS), labels: BOOL, position: en(NAV_POSITIONS) },
  hero: { style: en(HERO_STYLES), greeting: BOOL },
};
const CARD_LOOK_FIELDS: Record<keyof CardLook, Field> = {
  style: en(CARD_STYLES),
  tint: nm(0, 100),
  accent: HEX,
  glow: nm(0, 100),
  radius: nm(0, 40),
};

/** The saved look is at most this many bytes of JSON; a bigger one falls back to its preset alone. */
export const MAX_LOOK_BYTES = 4096;
export const RESOURCE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** `#rgb` / `#rrggbb` in any case to `#rrggbb`, or null. */
export function cleanHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return `#${h.toLowerCase()}`;
}

function cleanField(f: Field, v: unknown): string | number | boolean | undefined {
  switch (f.t) {
    case 'enum':
      return f.values.find((x) => x === v);
    case 'bool':
      return typeof v === 'boolean' ? v : undefined;
    case 'hex':
      return cleanHex(v) ?? undefined;
    case 'num': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
      const stepped = Math.round(v / f.step) * f.step;
      return Math.round(Math.min(f.hi, Math.max(f.lo, stepped)) * 100) / 100;
    }
  }
}

/** Only the known fields of `raw` that hold valid values (numbers clamped); undefined when none. */
function cleanSparse<T extends object>(
  raw: unknown,
  fields: Record<keyof T, Field>,
): Partial<T> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(fields)) {
    const v = cleanField(field as Field, raw[key]);
    if (v !== undefined) out[key] = v;
  }
  return Object.keys(out).length ? (out as Partial<T>) : undefined;
}

export function cleanCardLook(raw: unknown): CardLook | undefined {
  return cleanSparse<CardLook>(raw, CARD_LOOK_FIELDS);
}

/** A look from anything. Not an object = undefined (no look: the default preset). Unknown preset = the default; unknown keys are dropped; too big = the preset alone. */
export function cleanLook(raw: unknown): MobileLook | undefined {
  if (!isRecord(raw)) return undefined;
  const look: MobileLook = { preset: isLookPresetId(raw.preset) ? raw.preset : DEFAULT_LOOK_ID };
  const target = look as Record<string, unknown>;
  for (const section of Object.keys(LOOK_FIELDS) as LookSection[]) {
    const part = cleanSparse(raw[section], LOOK_FIELDS[section] as Record<string, Field>);
    if (part) target[section] = part;
  }
  if (isRecord(raw.photo) && typeof raw.photo.id === 'string' && RESOURCE_ID_RE.test(raw.photo.id))
    look.photo = { id: raw.photo.id };
  return JSON.stringify(look).length > MAX_LOOK_BYTES ? { preset: look.preset } : look;
}

/** A look as copyable text (the Look studio's export). */
export const lookToJson = (look: MobileLook): string => JSON.stringify(look, null, 2);

/** A look from pasted text, cleaned; null when it is not JSON or not an object (never throws). */
export function lookFromJson(text: string): MobileLook | null {
  if (text.length > MAX_LOOK_BYTES * 4) return null;
  try {
    return cleanLook(JSON.parse(text) as unknown) ?? null;
  } catch {
    return null;
  }
}
