import { isRecord } from '@/core/utils/guards.utils';

/**
 * A curtain made from an imported 3D model ("real model curtain", docs/curtains.md). It has ONE cloth layer: its role says which
 * entity drives it (the sheer net: `item.entity`; the sun-blocking cloth: `params.blackoutEntity`; a plain drape: `item.entity`).
 * Pure data and checks; the solver is `cloth-sim.utils.ts`, the drawing is `src/features/models/presentation/cloth-driver.tsx`.
 */
export type ClothRole = 'sheer' | 'blackout' | 'plain';
/** Where the cloth bunches up when the curtain opens. `auto` reads the mesh: a gap in the middle means a pair (both), else the nearer edge. */
export type ClothGather = 'auto' | 'left' | 'right' | 'both' | 'centre';

/** What a piece remembers about being a curtain (`CustomPiece.cloth`, `Def.cloth`). `hangFromTop`: the top edge of the model is the rod line (the default). */
export type ClothSpec = { role: ClothRole; gather: ClothGather; hangFromTop: boolean };

export const CLOTH_ROLES: readonly { id: ClothRole; label: string; help: string }[] = [
  {
    id: 'sheer',
    label: 'Sheer',
    help: 'A light net or voile: it follows the cover linked as the piece.',
  },
  {
    id: 'blackout',
    label: 'Sun-blocking',
    help: 'A heavy cloth: it follows the sun-blocking cover, and can close at dawn.',
  },
  {
    id: 'plain',
    label: 'Plain drape',
    help: 'One curtain with one cover: it follows the cover linked as the piece.',
  },
];

export const CLOTH_GATHERS: readonly { id: ClothGather; label: string }[] = [
  { id: 'auto', label: 'Automatic' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'both', label: 'Both sides' },
  { id: 'centre', label: 'Centre' },
];

export const isClothRole = (v: unknown): v is ClothRole =>
  v === 'sheer' || v === 'blackout' || v === 'plain';
export const isClothGather = (v: unknown): v is ClothGather =>
  v === 'auto' || v === 'left' || v === 'right' || v === 'both' || v === 'centre';

export const DEFAULT_CLOTH: ClothSpec = { role: 'sheer', gather: 'auto', hangFromTop: true };

/** A stored `cloth` block made valid (untrusted input: a file, a plan, a pack); undefined when it is not one. */
export function cleanCloth(raw: unknown): ClothSpec | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    role: isClothRole(raw.role) ? raw.role : DEFAULT_CLOTH.role,
    gather: isClothGather(raw.gather) ? raw.gather : DEFAULT_CLOTH.gather,
    hangFromTop: raw.hangFromTop !== false,
  };
}

type Params = Record<string, number | string | boolean> | undefined;

/** `params.clothHang` is the pin line in metres above the item's base (absent = the top edge); never more than this. */
export const MAX_HANG = 30;

/**
 * What a placed model curtain does: the piece's own spec (`def.cloth`) with the item's `params.curtainRole`, `params.curtainGather` and `params.clothHang` laid over it.
 * `hang` is the pin line in metres above the item's base, undefined = the top edge.
 */
export function clothOf(
  spec: ClothSpec | undefined,
  params: Params,
): { role: ClothRole; gather: ClothGather; hang: number | undefined } | null {
  const role = isClothRole(params?.curtainRole) ? params.curtainRole : spec?.role;
  if (!role) return null;
  const gather = isClothGather(params?.curtainGather)
    ? params.curtainGather
    : (spec?.gather ?? 'auto');
  const raw = params?.clothHang;
  const hang =
    typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw <= MAX_HANG ? raw : undefined;
  return { role, gather, hang };
}

/** Which curtain layer (`item.entity` is "sheer", `params.blackoutEntity` is "blackout") a model curtain of this role follows. */
export const layerOfRole = (role: ClothRole): 'sheer' | 'blackout' =>
  role === 'blackout' ? 'blackout' : 'sheer';
