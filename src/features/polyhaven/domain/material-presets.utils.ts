// The look of a catalog part as physically based numbers: the material class gives the base (roughness, metalness, sheen, how big a texture tile is: materials-pbr.utils.ts),
// the author's own `rough`/`metal`/`coat` on the part win, the finish of the piece (what it is: a desk, a fridge, a dog, see `hintOf`) fills in what the author left out, and the
// quality tier (`knobs().pbr`) decides how many of those layers are drawn. Pure: src/features/catalog/domain/part-materials.utils.ts turns a `Look` into a three.js material.
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { FLAT_ROUGH, MAT_CLASSES, guessClass } from './materials-pbr.utils';

/** What a tier draws of the material: basic = roughness only (no metal, no layers: Eco, which has no environment to reflect), standard = roughness and metalness, full = also clearcoat and sheen (Detailed, Ultra). */
export type PbrLevel = 'basic' | 'standard' | 'full';

/** What a piece is, as far as its finish goes: filled in once per catalog definition (`hintOf`). */
export type FinishHint = {
  /** A furniture piece that is varnished or lacquered at the factory (desk, table, shelf, wardrobe, kitchen unit). */
  furniture: boolean;
  /** Soft goods with a nap (velvet, plush, bouclé): more sheen, fully rough. */
  nap: boolean;
  /** Roughness of a part whose author named none: animals, plants, seasonal decoration and garden pieces are never as smooth as a plastic. */
  rough?: number;
  /** Fuzz of an animal's coat or a plush toy at the tiers with sheen. */
  fuzz?: number;
};

const FURNITURE_CATS: Readonly<Record<string, true>> = {
  Living: true,
  Bedroom: true,
  'Kitchen & dining': true,
  Office: true,
  Bathroom: true,
};
const FURNITURE_WORDS =
  /desk|table|shelf|shelves|bookcase|wardrobe|cabinet|drawer|dresser|chest|nightstand|bedside|sideboard|console|vanity|cupboard|unit|bench|stool|chair/i;
const NAP_WORDS = /velvet|plush|boucle|teddy|fleece|sherpa/i;
const ROUGH_BY_CAT: Readonly<Record<string, { rough: number; fuzz?: number }>> = {
  Animals: { rough: 0.92, fuzz: 0.35 },
  Seasonal: { rough: 0.78 },
  Garden: { rough: 0.8 },
  Outdoor: { rough: 0.75 },
};

/** The finish hint of a catalog definition from its label and category. */
export function hintOf(label: string, cat: string): FinishHint {
  const by = ROUGH_BY_CAT[cat];
  return {
    furniture: FURNITURE_CATS[cat] === true && FURNITURE_WORDS.test(label),
    nap: NAP_WORDS.test(label),
    ...(by ? { rough: by.rough, ...(by.fuzz ? { fuzz: by.fuzz } : {}) } : {}),
  };
}

export const NO_HINT: FinishHint = { furniture: false, nap: false };

/** The clearcoat each class gets when its roughness is below `below` (a glossy paint is lacquer, a glossy plastic is shiny, a polished stone is sealed); fades in over `fade`. */
const COAT: Partial<
  Record<NonNullable<Part['tex']>, { max: number; below: number; fade: number }>
> = {
  paint: { max: 1, below: 0.45, fade: 0.15 },
  plastic: { max: 0.8, below: 0.3, fade: 0.12 },
  stone: { max: 0.5, below: 0.4, fade: 0.15 },
  leather: { max: 0.25, below: 0.4, fade: 0.12 },
};
/** Varnished wood: the coat of furniture wood in the satin range. */
const VARNISH = { max: 0.3, below: 0.65, fade: 0.15 };
/** Parts whose roughness is this low (screens, mirrors, glass-like) are never textured. */
export const MIRROR_ROUGH = 0.12;
const COAT_ROUGH = 0.12; // clearcoat roughness of an explicit `Part.coat`
const COAT_SOFTEN = 0.15; // the layer under a clearcoat is this much rougher than the surface was authored (two lobes, not one)

/** What the owner's "Surface" sliders say (`Item.surface`): absolute values replacing the part's own. */
export type SurfaceOverride = { rough?: number; metal?: number };

export type Look = {
  cls: NonNullable<Part['tex']>;
  rough: number;
  metal: number;
  sheen: number;
  clearcoat: number;
  coatRough: number;
  /** The tier draws procedural maps (grain, weave, pores) for this part. */
  textured: boolean;
};

export type LookOpts = {
  pbr: PbrLevel;
  /** `knobs().textures`: 0 flat colours, 1 colour and roughness variation, 2 also normal maps. */
  textures: 0 | 1 | 2;
  hint?: FinishHint;
  surface?: SurfaceOverride;
};

const q = (n: number): number => Math.round(n * 20) / 20; // 0.05 steps: a bounded number of distinct materials

function coatOf(
  cls: Look['cls'],
  rough: number,
  metal: number,
  hint: FinishHint,
): { coat: number; fromCoat: boolean } {
  if (metal > 0.3) return { coat: 0, fromCoat: false };
  const spec = cls === 'wood' && hint.furniture ? VARNISH : COAT[cls];
  if (!spec) return { coat: 0, fromCoat: false };
  const c = spec.max * Math.min(1, Math.max(0, (spec.below - rough) / spec.fade));
  return { coat: c, fromCoat: c > 0 };
}

/**
 * The look of a part at a tier. `rough`, `metal` and `coat` of the part win over the class and the finish; the owner's surface sliders win over everything. Eco (`basic`) keeps
 * the flat look it always had (roughness only, no metal: there is no environment to reflect); `standard` adds the class roughness and metalness; `full` adds the clearcoat
 * of lacquer, varnish and polished stone and the sheen of fabric, with the layer under a coat a little rougher so the two highlights do not stack into one hard spot.
 */
export function resolveLook(
  p: Pick<Part, 'c' | 'tex' | 'rough' | 'metal' | 'coat'>,
  o: LookOpts,
): Look {
  const hint = o.hint ?? NO_HINT;
  const cls = p.tex ?? guessClass(p.c);
  const k = MAT_CLASSES[cls];
  const textured = o.textures > 0;
  const basic = o.pbr === 'basic';
  const rough = o.surface?.rough ?? p.rough ?? hint.rough ?? (basic ? FLAT_ROUGH : k.rough);
  // Eco has no environment to reflect: a metal there would draw black, so it stays a dielectric unless the owner asks (and then at most 0.6)
  const metal = basic
    ? Math.min(0.6, o.surface?.metal ?? 0)
    : Math.min(1, o.surface?.metal ?? p.metal ?? k.metal);
  if (o.pbr !== 'full')
    return { cls, rough, metal, sheen: 0, clearcoat: 0, coatRough: COAT_ROUGH, textured };
  const sheen = hint.nap ? 0.9 : Math.max(k.sheen, hint.fuzz ?? 0);
  if (p.coat !== undefined)
    return { cls, rough, metal, sheen, clearcoat: p.coat, coatRough: COAT_ROUGH, textured };
  if (cls === 'ceramic')
    return { cls, rough, metal, sheen, clearcoat: k.clearcoat, coatRough: 0.12, textured };
  const { coat, fromCoat } = coatOf(cls, rough, metal, hint);
  return {
    cls,
    rough: fromCoat ? Math.min(1, rough + COAT_SOFTEN * Math.min(1, coat / 0.5)) : rough,
    metal,
    sheen,
    clearcoat: coat,
    coatRough: fromCoat ? Math.max(0.04, rough * 0.5) : COAT_ROUGH,
    textured,
  };
}

/** The numbers of a look rounded to the steps a shared material is keyed by. */
export const lookKey = (l: Look): string =>
  `${l.cls}|${q(l.rough)}|${q(l.metal)}|${q(l.sheen)}|${q(l.clearcoat)}|${Math.round(l.coatRough * 100)}`;
