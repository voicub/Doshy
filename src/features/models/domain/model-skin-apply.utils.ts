import { Color, type Material, type Texture } from 'three';
import { parseSkinRef, type SkinMaterial, type SkinProjection } from './model-skin.utils';
import { lookOf } from './model-skin-looks.utils';
import { patchBoxUv, skinTransform } from './model-skin-uv.utils';

/**
 * Draws a skin (`Item.skin`, src/features/models/domain/model-skin.utils.ts) on a PRIVATE clone of one material of a placed copy. The clone is made by
 * the tinter (`createTinter`, model-tint-apply.utils.ts): one clone per material per copy, shared by tint, skin and glow. Nothing here makes a mesh, a
 * light or a draw call; the pictures are shared (a `Texture.clone()` shares its `Source`, so three uploads the image once per size, see below).
 *
 * three's `WebGLTextures` keeps one GL texture per (`Source`, wrap, filters, anisotropy, colour space, flipY, format ...) and counts its users: a clone
 * with equal settings joins it, and `dispose()` on a clone only gives its use back (the GL texture goes with the last one). So a clone is disposed by
 * whoever made it and never touches the shared picture. A clone starts at `version` 0, which three never uploads: it gets its base's version, NOT
 * `needsUpdate` (that would bump the shared Source and upload the picture again for every copy).
 */

/** The pictures of one loaded skin reference: the colour picture, and the library's roughness and normal pictures where the tier draws them. */
export type SkinTextures = { map: Texture; roughnessMap?: Texture; normalMap?: Texture };

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const;
type Slot = (typeof SLOTS)[number];

/** A material a skin can dress: a base colour and a `map` slot (standard, physical, basic, lambert ...). Anything else is skipped. */
type Skinnable = Material & {
  color: Color;
  map: Texture | null;
  normalMap?: Texture | null;
  roughnessMap?: Texture | null;
  metalnessMap?: Texture | null;
  aoMap?: Texture | null;
  roughness?: number;
  metalness?: number;
};
export const skinnable = (m: Material): m is Skinnable =>
  'color' in m && m.color instanceof Color && 'map' in m;

/** What one clone wears: the pictures it was made from and the texture clones it owns (to dispose). */
export type Worn = {
  textures: SkinTextures;
  proj: SkinProjection;
  keep: boolean;
  owned: Texture[];
};

const WHITE = '#ffffff';

/** A private texture over the same picture: same settings (one GL texture), own transform. */
function privateTexture(t: Texture, owned: Texture[]): Texture {
  const c = t.clone();
  c.version = t.version;
  owned.push(c);
  return c;
}

function setTransform(textures: readonly Texture[], skin: SkinMaterial) {
  const t = skinTransform(skin.proj ?? 'uv', skin.rep ?? [1, 1], skin.rot ?? 0, skin.off ?? [0, 0]);
  for (const tex of textures) {
    tex.repeat.set(...t.repeat);
    tex.rotation = t.rotation;
    tex.offset.set(...t.offset);
    tex.center.set(...t.centre);
  }
}

/**
 * Dress `clone` (a private copy of `base`) in `skin`, whose pictures are `textures`. `tintHex` is the item's colour for this material (it multiplies the
 * picture as today), white without one; a procedural look without a colour uses the look's own base colour. The old normal, roughness, metalness and
 * occlusion pictures belong to the old picture and are dropped unless `skin.keep` (the library's roughness and normal pictures take their place). Emissive,
 * opacity and alpha are not touched. `worn` is what the clone wore before: the same pictures only move (repeat, turn, offset, colour: no new texture, no
 * shader work), a different picture or projection swaps in new texture clones before the old ones are disposed.
 */
export function wearSkin(
  clone: Material,
  base: Material,
  skin: SkinMaterial,
  textures: SkinTextures,
  tintHex: string | undefined,
  worn?: Worn,
): Worn | undefined {
  if (!skinnable(clone) || !skinnable(base)) return worn;
  const ref = parseSkinRef(skin.tex);
  const look = ref?.type === 'look' ? lookOf(ref.id) : undefined;
  clone.color.set(tintHex ?? look?.colour ?? WHITE);
  const [proj, keep] = [skin.proj ?? 'uv', !!skin.keep];
  if (worn && worn.textures === textures && worn.proj === proj && worn.keep === keep) {
    setTransform(worn.owned, skin);
    return worn;
  }

  const owned: Texture[] = [];
  const shared = new Map<Texture, Texture>(); // the roughness and metalness pictures of a glTF are often one texture: one clone
  const own = (t: Texture) => {
    const c = shared.get(t) ?? privateTexture(t, owned);
    shared.set(t, c);
    return c;
  };
  const picked = (slot: Slot): Texture | null => {
    if (slot === 'map') return textures.map;
    const library =
      slot === 'normalMap'
        ? textures.normalMap
        : slot === 'roughnessMap'
          ? textures.roughnessMap
          : undefined;
    if (!keep) return library ?? null;
    return base[slot] ?? null;
  };
  for (const slot of SLOTS) {
    if (!(slot in clone)) continue;
    const t = picked(slot);
    // the library's pictures and, in box projection, the kept ones too (their own UVs would not match the box mapping) follow this skin's transform
    const follows =
      slot === 'map' || t === textures.roughnessMap || t === textures.normalMap || proj === 'box';
    clone[slot] = t && follows ? own(t) : t;
  }
  if ('metalness' in clone && base.metalnessMap && !keep) clone.metalness = 0;
  if ('roughness' in clone && textures.roughnessMap && !keep) clone.roughness = 1;
  setTransform(owned, skin);
  if (proj === 'box') patchBoxUv(clone);
  else {
    clone.onBeforeCompile = base.onBeforeCompile;
    clone.customProgramCacheKey = base.customProgramCacheKey;
  }
  clone.needsUpdate = true;
  if (worn) for (const t of worn.owned) t.dispose();
  return { textures, proj, keep, owned };
}

/** Give `clone` the pictures, scalar values and shader of `base` back (the colour is the caller's: tint or base) and free what the skin made. */
export function undressSkin(clone: Material, base: Material, worn: Worn) {
  if (skinnable(clone) && skinnable(base)) {
    for (const slot of SLOTS) if (slot in clone) clone[slot] = base[slot] ?? null;
    if ('roughness' in clone) clone.roughness = base.roughness;
    if ('metalness' in clone) clone.metalness = base.metalness;
    clone.onBeforeCompile = base.onBeforeCompile;
    clone.customProgramCacheKey = base.customProgramCacheKey;
    clone.needsUpdate = true;
  }
  disposeWorn(worn);
}

/** Dispose the texture clones a skin made (the pictures they share stay: the registry owns those). */
export function disposeWorn(worn: Worn) {
  for (const t of worn.owned) t.dispose();
}
