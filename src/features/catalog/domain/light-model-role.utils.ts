import type { Def } from './catalog.utils';
import type { LightRole, LightSpec } from './light-spec.model';

type Dims = { w: number; d: number; h: number };

/** Height of the ceiling a pendant hangs from (m above its floor): the same 2.6 m the catalog pendants are drawn for (decor/lights.utils.ts). */
export const CEILING_Y = 2.6;
const WARM = '#ffd9a0';
const MAX_DIM = 30;

/** The roles a model light can have: what the picker offers and how each one behaves. */
export const LIGHT_ROLES: readonly { id: LightRole; label: string; help: string }[] = [
  {
    id: 'floor',
    label: 'Floor or table lamp',
    help: 'Stands on the floor or on a surface. The light starts near its top.',
  },
  {
    id: 'pendant',
    label: 'Pendant or ceiling light',
    help: 'Hangs from the ceiling: a cord is drawn up to it. It is never blocked by walls.',
  },
  {
    id: 'wall',
    label: 'Wall light',
    help: 'Hangs on a wall like a sconce and goes with the wall when walls are cut away.',
  },
  {
    id: 'strip',
    label: 'Strip or light bar',
    help: 'Long and thin: an LED strip, a light bar, a string of lights. Stretched to the length of the piece it replaces.',
  },
  {
    id: 'spot',
    label: 'Spot or track light',
    help: 'A head that lights what is below it, hung from the ceiling.',
  },
];

export const isLightRole = (v: unknown): v is LightRole => LIGHT_ROLES.some((r) => r.id === v);

/** Roles that hang from the ceiling: walls never matter to them (same class as the catalog's "ceiling" kinds). */
const CEILING_ROLES: readonly LightRole[] = ['pendant', 'spot'];

/**
 * Whether a piece hangs from the ceiling: a catalog kind with "ceiling" in its id (the old rule) or a model light with a pendant or spot role. One answer for
 * placement, tilting, perching and carrying, so a model pendant is treated exactly like a catalog one.
 */
export const hangsFromCeiling = (
  kind: string,
  def?: { light?: { role?: LightRole } } | null,
): boolean =>
  /ceiling/.test(kind) || (!!def?.light?.role && CEILING_ROLES.includes(def.light.role));

/** Where the emitter starts, as a share of the model's height, and its intensity scale, per role. */
const START: Record<LightRole, { share: number; k: number }> = {
  floor: { share: 0.9, k: 1 },
  pendant: { share: 0.35, k: 1 },
  wall: { share: 0.5, k: 0.8 },
  strip: { share: 0.5, k: 0.5 },
  spot: { share: 0.3, k: 0.7 },
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The light a model gets when it is made a light of `role`: the emitter near the role's usual spot, warm white. */
export function defaultLight(role: LightRole, h: number, color = WARM): LightSpec {
  const s = START[role];
  return {
    y: r3(clamp(h * s.share, 0, h)),
    color,
    ...(s.k === 1 ? {} : { k: s.k }),
    role,
  };
}

/** Pieces that have a light but are not lamps: they stay what they are when replaced (a TV keeps its screen glow, a fireplace its fire). */
const NOT_A_LAMP =
  /\b(tv|television|monitor|laptop|tablet|ultrabook|display|screen|frame|aquarium|fish|desk(?! lamp)|fireplace|stove|burner|fire|christmas tree|lit tree|tree wrap|tree topper|cabinet|kennel|coop|gazebo|echo|marker|heater|reindeer|santa|snowman|pumpkin|ghost|gingerbread|nativity|snow globe|cake|projector|mirror)\b/;
const CEILING_WORDS = /ceiling|pendant|chandelier|track|downlight/;
const SPOT_WORDS = /track|spotlight|downlight/;
const STRIP_WORDS = /strip|rope|\bbar\b|festoon|fairy|string|garland|icicle|neon|hedge/;

/**
 * The role the words of a lamp's name point to: a ceiling fixture or pendant, a spot or track, a wall light (a sconce, or anything `onWall`), a strip or string, else a lamp
 * that stands. Used for catalog lamps and as the starting role of a model made a light from its name.
 */
export function roleFromText(text: string, onWall = false): LightRole {
  const t = text.toLowerCase();
  if (CEILING_WORDS.test(t)) return SPOT_WORDS.test(t) ? 'spot' : 'pendant';
  if (STRIP_WORDS.test(t)) return 'strip';
  return onWall || /sconce|\bwall\b/.test(t) ? 'wall' : 'floor';
}

/**
 * The role of a catalog light, from what it is called (`roleFromText`).
 * null for a piece with no light or one that only has a light on the side (a TV, a fireplace, an aquarium, a desk with LEDs), and for anything that is not a lamp.
 */
export function lightRoleOf(def: Def, kind: string): LightRole | null {
  if (!def.light || def.car || def.rack || def.gear || def.critter || def.stair || def.lift)
    return null;
  if (def.model && def.light.role) return def.light.role; // a model made a light says what it is
  const text = `${kind} ${def.label} ${def.tags ?? ''}`.toLowerCase();
  return NOT_A_LAMP.test(text) ? null : roleFromText(text, !!def.wall);
}

/** Whether `def` is a model piece that was made a light (a role on its light): the catalog files it under Lights and it gets the glow and cord drawn. */
export const isModelLight = (def: Pick<Def, 'model' | 'light'>): boolean =>
  !!def.model && !!def.light?.role;

/**
 * The size a lamp model gets inside the place of the piece it replaces, never stretched (one scale for all three sides):
 * a standing lamp keeps its height (its footprint may grow to twice the old one, at least 60 cm), a pendant or spot keeps the old width
 * (never taller than 1.2 m), a wall light fits the old footprint (never taller than 80 cm), a strip takes the old length on its long side.
 * null when the model or the old box has no usable size.
 */
export function fitLamp(
  role: LightRole,
  native: { x: number; y: number; z: number },
  box: Dims,
): Dims | null {
  const sides = [native.x, native.y, native.z, box.w, box.d, box.h];
  if (!sides.every((v) => Number.isFinite(v) && v > 0)) return null;
  const wide = Math.max(native.x, native.z);
  const oldWide = Math.max(box.w, box.d);
  const k =
    role === 'floor'
      ? Math.min(box.h / native.y, Math.max(0.6, 2 * oldWide) / wide)
      : role === 'pendant' || role === 'spot'
        ? Math.min(oldWide / wide, 1.2 / native.y)
        : role === 'wall'
          ? Math.min(box.w / native.x, box.d / native.z, 0.8 / native.y)
          : oldWide / wide;
  const r = (v: number) => clamp(Math.floor(v * k * 1000) / 1000, 0.01, MAX_DIM);
  return { w: r(native.x), d: r(native.z), h: r(native.y) };
}

/** A ceiling light whose light is this close to the top of its piece sits against the ceiling (a flat panel, a dome), not on a cord (m). */
const FLUSH = 0.2;

/**
 * How high above the floor the model's base goes when it replaces a piece that hangs (a pendant, a ceiling light, a spot, a wall light): its middle goes where the old light was,
 * but never so high that its top passes the top of the old piece (the ceiling it hung from). A ceiling light that sat against the ceiling (its light within 20 cm of the top)
 * stays against it: the model's top is the old top. A standing lamp keeps the elevation it had (undefined = leave it).
 */
export function hungElevation(
  role: LightRole,
  old: { elev?: number; h: number },
  oldLightY: number,
  newH: number,
): number | undefined {
  if (role === 'floor' || role === 'strip') return undefined;
  const base = old.elev ?? 0;
  const top = base + old.h;
  const flush = CEILING_ROLES.includes(role) && top - (base + oldLightY) <= FLUSH;
  const want = flush ? top - newH : base + oldLightY - newH / 2;
  return r3(clamp(want, 0, Math.max(0, top - newH)));
}

/**
 * The light a model keeps from the lamp it replaces: its colour, its intensity share and the shimmer of fairy lights and candle flames. A standing lamp or a strip keeps the share
 * of its height the light was at; a hanging one starts at the role's usual spot (the old height included the cord).
 */
export function lightOfSwap(def: Def, role: LightRole, fit: Dims): LightSpec {
  const old = def.light;
  const twinkle = Math.max(0, ...def.parts.map((p) => (p.glow ? (p.twinkle ?? 0) : 0)));
  const share =
    role === 'floor' || role === 'strip'
      ? clamp((old?.y ?? def.h * 0.8) / def.h, 0, 1)
      : START[role].share;
  return {
    y: r3(clamp(share * fit.h, 0, fit.h)),
    color: old?.color ?? WARM,
    ...(old?.k !== undefined ? { k: old.k } : START[role].k !== 1 ? { k: START[role].k } : {}),
    role,
    ...(twinkle > 0 ? { twinkle } : {}),
  };
}

/** The emitter moved with the piece when it is resized (a model made bigger in My pieces keeps its light in the same place on it). */
export function scaleLight(light: LightSpec, from: Dims, to: Dims): LightSpec {
  const kx = to.w / from.w;
  const ky = to.h / from.h;
  const kz = to.d / from.d;
  return {
    ...light,
    y: r3(clamp(light.y * ky, 0, to.h)),
    ...(light.x !== undefined ? { x: r3(clamp(light.x * kx, -to.w / 2, to.w / 2)) } : {}),
    ...(light.z !== undefined ? { z: r3(clamp(light.z * kz, -to.d / 2, to.d / 2)) } : {}),
  };
}

/** A change of type moves the emitter to where the new type usually has it and takes its intensity share (a pendant's light is in its shade, not at the top a lamp's is); colour, sideways offsets and shimmer stay. */
export function reseatLight(light: LightSpec, role: LightRole, h: number): LightSpec {
  const start = defaultLight(role, h, light.color);
  return {
    ...start,
    ...(light.x !== undefined ? { x: light.x } : {}),
    ...(light.z !== undefined ? { z: light.z } : {}),
    ...(light.twinkle !== undefined ? { twinkle: light.twinkle } : {}),
  };
}

/** The emitter presets of the Light section: the top, the middle or the bottom of the model, in the middle sideways. */
export function emitterPreset(preset: 'top' | 'centre' | 'bottom', h: number): { y: number } {
  const edge = Math.min(0.03, h / 4); // just inside the model so the light is not outside its own shade
  return { y: r3(preset === 'top' ? h - edge : preset === 'bottom' ? edge : h / 2) };
}

/** How far under the ceiling a pendant or spot starts when it is placed from My pieces (m): the cord the owner sees; the elevation field changes it. */
const HANG = { pendant: 0.5, spot: 0.1 } as const;
/** Where the middle of a wall light starts when it is placed (m): about eye level. */
const WALL_EYE = 1.7;

/**
 * The elevation a model light is placed at from My pieces, so it does not start on the floor: a pendant hangs on a short cord, a spot just under the ceiling, a wall
 * light at eye level. undefined for a standing lamp and a strip (they stand where they are put) and for anything that is not a model light.
 */
export function startElevation(def: Pick<Def, 'model' | 'light' | 'h'>): number | undefined {
  const role = def.model ? def.light?.role : undefined;
  if (role === 'pendant' || role === 'spot') return r3(Math.max(0, CEILING_Y - def.h - HANG[role]));
  return role === 'wall' ? r3(Math.max(0, WALL_EYE - def.h / 2)) : undefined;
}
