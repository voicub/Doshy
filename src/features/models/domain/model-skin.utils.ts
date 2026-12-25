import type { Plan } from '@/features/plans/domain/plan.model';
import { isRecord } from '@/core/utils/guards.utils';
import { MAX_TINT_KEY, MAX_TINT_MATERIALS } from './model-tint.utils';

/**
 * Which picture one material of a placed imported model wears instead of its own (`Item.skin`). The material keys are the ones of `Item.tint`
 * (`materialKeys`, src/features/models/domain/model-tint-apply.utils.ts), so one material can have a colour and a texture: the colour multiplies the
 * texture exactly as it multiplies the model's own picture. Absent = the model's own pictures. The piece in My pieces is never touched.
 *
 * `tex` names where the picture comes from (`parseSkinRef`):
 * - `img:skin-<24 hex>`  a picture the owner uploaded (a resource of kind `image`, `SKIN_IMAGE`), downscaled before it is stored;
 * - `mat:mat-<24 hex>`   a stored Poly Haven texture (kind `material`: colour, roughness and normal pictures);
 * - `photo:floor-<24 hex>`  a stored floor photo texture (kind `floor-photo`);
 * - `look:<id>`          a procedural material look (`SKIN_LOOKS`: wood, fabric, leather, metal ...), drawn on the device, nothing stored.
 *
 * `proj`: `uv` (default) maps the picture through the model's own UVs; `box` ignores them and maps it in metres along the dominant axis of each face, for
 * models with no UVs. `rep`: how often the picture repeats, per UV square in `uv` mode and per metre in `box` mode (default [1, 1]); `rot` degrees about
 * the picture's centre; `off` offset in picture widths. `keep`: keep the material's own normal, roughness, metalness and occlusion pictures (default: they
 * are dropped, they belong to the old picture).
 */
export type SkinProjection = 'uv' | 'box';
export type SkinMaterial = {
  tex: string;
  rep?: [number, number];
  rot?: number;
  off?: [number, number];
  proj?: SkinProjection;
  keep?: true;
};
export type ItemSkin = { materials?: Record<string, SkinMaterial> };

export const MAX_SKIN_MATERIALS = MAX_TINT_MATERIALS;
export const SKIN_REP = { min: 0.02, max: 100 } as const;
export const SKIN_OFF = { min: -1, max: 1 } as const;

/** What an uploaded picture may be: it is decoded in the browser, redrawn at most `maxPx` on its longest side and stored as WebP (or JPEG where WebP cannot be encoded). */
export const SKIN_IMAGE = {
  idPrefix: 'skin-',
  /** The resource id of a stored upload: "skin-" and the first 24 hex digits of the SHA-256 of its (downscaled) bytes, so the same picture is stored once. */
  idRe: /^skin-[0-9a-f]{24}$/,
  mimes: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
  maxSourceBytes: 12 * 1024 * 1024,
  maxPx: 2048,
  /** The `meta` a stored upload carries, so the library can tell it from a plan picture (kind `image` is shared with traced floor plans). */
  meta: { use: 'skin' },
} as const;

const MAT_RE = /^mat-[0-9a-f]{24}$/;
const PHOTO_RE = /^floor-[0-9a-f]{24}$/;

/** The ids of the procedural looks (`SKIN_LOOKS` in model-skin-looks.utils.ts holds their labels, colours and tile sizes; kept apart so loading a plan never pulls the texture tables in). */
export const SKIN_LOOK_IDS: readonly string[] = [
  'wood',
  'planks',
  'fabric',
  'leather',
  'metal',
  'stone',
  'concrete',
  'brick',
  'tile',
  'carpet',
  'plaster',
];

export type SkinRefType = 'img' | 'mat' | 'photo' | 'look';
export type SkinRef = { type: SkinRefType; id: string };

/** `img:skin-...`, `mat:mat-...`, `photo:floor-...` or `look:wood` read apart; null for anything else (a bad id, an unknown look, another prefix). */
export function parseSkinRef(tex: unknown): SkinRef | null {
  if (typeof tex !== 'string') return null;
  const at = tex.indexOf(':');
  if (at < 0) return null;
  const type = tex.slice(0, at);
  const id = tex.slice(at + 1);
  if (type === 'img') return SKIN_IMAGE.idRe.test(id) ? { type, id } : null;
  if (type === 'mat') return MAT_RE.test(id) ? { type, id } : null;
  if (type === 'photo') return PHOTO_RE.test(id) ? { type, id } : null;
  return type === 'look' && SKIN_LOOK_IDS.includes(id) ? { type, id } : null;
}

export const skinRef = (type: SkinRefType, id: string): string => `${type}:${id}`;

/** The resource a reference lives in, or null for a procedural look (it needs none). */
export const skinResourceId = (ref: SkinRef | null): string | null =>
  ref && ref.type !== 'look' ? ref.id : null;

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;

const pair = (v: unknown, lo: number, hi: number): [number, number] | undefined => {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const [a, b] = [num(v[0], lo, hi), num(v[1], lo, hi)];
  return a === undefined || b === undefined ? undefined : [a, b];
};

/** Degrees into (-180, 180]. */
export const normaliseTurn = (deg: number): number => {
  const t = ((((deg + 180) % 360) + 360) % 360) - 180;
  return t === -180 ? 180 : t || 0;
};

/** One material's skin made valid; null when its reference is unusable. Defaults (`rep` [1,1], `rot` 0, `off` [0,0], `proj` uv, no `keep`) are not written. */
export function cleanSkinMaterial(raw: unknown): SkinMaterial | null {
  if (!isRecord(raw) || !parseSkinRef(raw.tex)) return null;
  const rep = pair(raw.rep, SKIN_REP.min, SKIN_REP.max);
  const rot = num(raw.rot, -1e6, 1e6);
  const off = pair(raw.off, SKIN_OFF.min, SKIN_OFF.max);
  const turn = rot === undefined ? 0 : normaliseTurn(rot);
  return {
    tex: raw.tex as string,
    ...(rep && (rep[0] !== 1 || rep[1] !== 1) ? { rep } : {}),
    ...(turn ? { rot: turn } : {}),
    ...(off && (off[0] !== 0 || off[1] !== 0) ? { off } : {}),
    ...(raw.proj === 'box' ? { proj: 'box' as const } : {}),
    ...(raw.keep === true ? { keep: true as const } : {}),
  };
}

/** A skin made valid: bad references, empty, over long or dangerous keys and anything past 32 materials are dropped; undefined when nothing is left. */
export function cleanSkin(raw: unknown): ItemSkin | undefined {
  if (!isRecord(raw) || !isRecord(raw.materials)) return undefined;
  const entries = Object.entries(raw.materials).flatMap(([key, v]) => {
    const m = cleanSkinMaterial(v);
    return m &&
      key.length > 0 &&
      key.length <= MAX_TINT_KEY &&
      key !== '__proto__' &&
      !CONTROL.test(key)
      ? [[key, m] as const]
      : [];
  });
  return entries.length
    ? { materials: Object.fromEntries(entries.slice(0, MAX_SKIN_MATERIALS)) }
    : undefined;
}
const CONTROL = /[\u0000-\u001f\u007f]/;

/** The skin of material `key`, or undefined when it keeps its own pictures. */
export function skinFor(skin: ItemSkin | undefined, key: string): SkinMaterial | undefined {
  return skin?.materials && Object.hasOwn(skin.materials, key) ? skin.materials[key] : undefined;
}

/** The skin with one material's entry set (`null` clears it). Undefined when nothing is left. */
export function withSkinMaterial(
  skin: ItemSkin | undefined,
  key: string,
  value: SkinMaterial | null,
): ItemSkin | undefined {
  const rest = Object.entries(skin?.materials ?? {}).filter(([k]) => k !== key);
  return cleanSkin({ materials: Object.fromEntries(value ? [...rest, [key, value]] : rest) });
}

/** Every distinct stored resource (uploads, Poly Haven textures, floor photos) the skins of `items` use. A procedural look needs none. */
export function skinResourceIds(items: readonly { skin?: ItemSkin }[]): string[] {
  const ids = new Set<string>();
  for (const it of items)
    for (const m of Object.values(it.skin?.materials ?? {})) {
      const id = skinResourceId(parseSkinRef(m.tex));
      if (id) ids.add(id);
    }
  return [...ids];
}

/** The plan with every item's `skin` made valid. The same object when nothing needs fixing (nearly always). */
export function withItemSkins(plan: Plan): Plan {
  if (!plan.items.some((i) => i.skin !== undefined)) return plan;
  let changed = false;
  const items = plan.items.map((i) => {
    if (i.skin === undefined) return i;
    const skin = cleanSkin(i.skin);
    if (JSON.stringify(skin) === JSON.stringify(i.skin)) return i;
    changed = true;
    const { skin: _bad, ...rest } = i;
    return skin ? { ...rest, skin } : rest;
  });
  return changed ? { ...plan, items } : plan;
}
