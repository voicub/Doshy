import { Color, MeshPhysicalMaterial, MeshStandardMaterial, type Material } from 'three';
import type { Part } from './catalog.utils';
import { PBR_TILE_M, ROUGH_MEAN } from '@/features/polyhaven/domain/materials-pbr.utils';
import {
  MIRROR_ROUGH,
  lookKey,
  resolveLook,
  type FinishHint,
  type Look,
  type SurfaceOverride,
} from '@/features/polyhaven/domain/material-presets.utils';
import { useQuality, knobsOf, type Knobs } from '@/core/lib/quality.store';
import { applyWorldUV, pbrTexture } from '@/features/scene3d/domain/pbr.utils';
import { specGainOf, withSpecGain } from '@/features/scene3d/domain/spec-env.utils';
import { installSpecEnvGain } from '@/features/scene3d/domain/spec-env-install.utils';
import { disposePartGeometries } from './part-geometry.utils';
import { disposeBaked } from './part-merge.utils';
import { disposeLater } from '@/core/utils/dispose-later.utils';

export const AWAY_OPACITY = 0.22; // a car whose device_tracker says not_home stands as a ghost
export const GLASS_OPACITY = 0.3; // glass parts (railings, windows of garden pieces): see-through with a reflective sheen

// One material per (look, colour, glass, ghost, tier look), shared by every part that looks the same: a scene of ~1000 pieces needs a few dozen, not thousands. The look is rounded
// to steps of 0.05 (material-presets.utils.ts `lookKey`), so the owner's Surface sliders cannot make the cache grow without bound.
// Glow parts are the exception (their emissive is driven per piece): the caller keeps its own material for those.

installSpecEnvGain(); // before the first material compiles: the define a glossy material sets is only read by a patched chunk
const MAX_MATERIALS = 300;
const cache = new Map<string, Material>();
const WHITE = new Color('#ffffff');

/** What a tier draws of a part's material: the maps (`textures`, `textureSize`) and the layers (`pbr`). */
type MatKnobs = Pick<Knobs, 'textures' | 'textureSize' | 'pbr'>;
/** What the caller knows about the piece the part belongs to. */
export type PartLookOpts = { hint?: FinishHint; surface?: SurfaceOverride };

function build(p: Part, color: string, ghost: boolean, look: Look, k: MatKnobs): Material {
  const common = {
    color,
    emissive: '#000000',
    transparent: ghost || !!p.glass,
    opacity: ghost ? AWAY_OPACITY : p.glass ? GLASS_OPACITY : 1,
    depthWrite: !ghost && !p.glass,
  };
  const gain = k.pbr === 'basic' ? 1 : specGainOf(look, !!p.glass); // Eco has no environment to mirror
  if (p.glass)
    return withSpecGain(
      new MeshStandardMaterial({ ...common, roughness: 0.05, metalness: 0.15 }),
      gain,
    );
  const layered = look.clearcoat > 0 || look.sheen > 0;
  const maps = look.textured && look.rough >= MIRROR_ROUGH; // mirror, glass and lacquer: no micro texture to roughen them
  const base = maps ? pbrTexture(look.cls, k.textureSize, { normal: k.textures === 2 }) : null;
  const opts = {
    ...common,
    roughness: base ? Math.min(1, look.rough / ROUGH_MEAN) : look.rough,
    metalness: look.metal,
    ...(base && { map: base.map, roughnessMap: base.roughnessMap }),
    ...(base?.normalMap && { normalMap: base.normalMap }),
  }; // three warns about a key that is present but undefined
  const mat = layered ? new MeshPhysicalMaterial(opts) : new MeshStandardMaterial(opts);
  if (mat instanceof MeshPhysicalMaterial) {
    mat.sheen = look.sheen;
    mat.sheenRoughness = 0.5;
    mat.sheenColor = new Color(color).lerp(WHITE, 0.5);
    mat.clearcoat = look.clearcoat;
    mat.clearcoatRoughness = look.coatRough;
  }
  if (base) applyWorldUV(mat, PBR_TILE_M[look.cls]);
  return withSpecGain(mat, gain);
}

/**
 * The shared material of a non-glow part painted `color`; `ghost` = the away look of a car or pet whose tracker says not home. `opts.hint` is what the piece is (desk, fridge, dog:
 * material-presets.utils.ts `hintOf`), `opts.surface` the owner's Surface sliders for a part that takes the piece's colour.
 */
export function partMaterial(
  p: Part,
  color: string,
  ghost: boolean,
  k: MatKnobs,
  opts: PartLookOpts = {},
): Material {
  const look = resolveLook(p, { pbr: k.pbr, textures: k.textures, ...opts });
  const key = `${lookKey(look)}|${color}|${p.glass ? 'g' : ''}|${ghost ? 'a' : ''}|${look.textured ? k.textures : 0}|${k.textureSize}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const mat = build(p, color, ghost, look, k);
  cache.set(key, mat);
  if (cache.size > MAX_MATERIALS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.get(oldest)?.dispose();
      cache.delete(oldest);
    }
  }
  return mat;
}

/** A tier change makes every cached material stale (other textures, size, layers): retire them (freed once the meshes that still hold them are gone) and let the scene re-render with the new knobs. */
function disposeMaterials() {
  disposeLater(cache.values());
  cache.clear();
}

/** Other rounding, textures or size also make the geometries stale. */
function disposePartCaches() {
  disposeMaterials();
  disposePartGeometries();
  disposeBaked();
}

if (typeof window !== 'undefined') {
  let tier = useQuality.getState().tier;
  useQuality.subscribe((s) => {
    if (s.tier === tier) return;
    const a = knobsOf(tier),
      b = knobsOf(s.tier);
    tier = s.tier;
    if (
      a.bevelSegments !== b.bevelSegments ||
      a.textures !== b.textures ||
      a.textureSize !== b.textureSize
    )
      disposePartCaches();
    else if (a.pbr !== b.pbr) disposeMaterials();
  });
}
