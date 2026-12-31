import { Color, Mesh, type Material, type Object3D, type Texture } from 'three';
import { skinFor, type ItemSkin } from './model-skin.utils';
import {
  disposeWorn,
  skinnable,
  undressSkin,
  wearSkin,
  type SkinTextures,
  type Worn,
} from './model-skin-apply.utils';
import { tintFor, MAX_TINT_KEY, type ItemTint } from './model-tint.utils';
import { surfaceFor, type ItemSurface, type SurfaceTweak } from './model-surface.utils';

/** A material the tint can paint: it has a base colour, and maybe a picture that colour multiplies. */
type Paintable = Material & { color: Color; map?: Texture | null };
const paintable = (m: Material): m is Paintable => 'color' in m && m.color instanceof Color;
const materialsOf = (mesh: Mesh): Material[] =>
  Array.isArray(mesh.material) ? mesh.material : [mesh.material];

/**
 * The colour a material is drawn in when the owner picks `hex` for it. A textured material keeps its picture and the pick multiplies it (and the
 * material's own base colour, the glTF base colour factor): white leaves the picture as it is, green turns a grey sofa fabric green. An untextured
 * material has nothing to multiply, so the pick replaces its base colour. Both in three's working (linear) space, as the shader multiplies them.
 */
export function tintedColour(base: Color, textured: boolean, hex: string): Color {
  const pick = new Color(hex);
  return textured ? pick.multiply(base) : pick;
}

/**
 * Every material of a model with its stable key, in the order the optimiser wrote them (the "near" group, else the whole model, one material per
 * mesh): the material's name, "Material n" for one without a name, and " 2", " 3" after a name used again. The same file always gives the same
 * keys, and the keys do not depend on the quality tier (the "far" group can drop a tiny mesh, so it is never used for the order).
 */
export function materialKeys(root: Object3D): Map<Material, string> {
  const keys = new Map<Material, string>();
  const used = new Set<string>();
  let unnamed = 0;
  (root.getObjectByName('near') ?? root).traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of materialsOf(o)) {
      if (keys.has(m)) continue;
      const name = m.name.trim().slice(0, MAX_TINT_KEY - 8);
      let key = name || `Material ${++unnamed}`;
      for (let n = 2; used.has(key); n++) key = `${name || 'Material'} ${n}`;
      used.add(key);
      keys.set(m, key);
    }
  });
  return keys;
}

/** One material of a model as the colour list shows it. */
export type MaterialInfo = {
  key: string;
  /** The material's own base colour, `#rrggbb`. */
  hex: string;
  /** The picture the base colour multiplies, when the material has one. */
  map: Texture | null;
  /** The material's own roughness and metalness factors (standard and physical materials): the start of the Surface sliders. */
  rough?: number;
  metal?: number;
};

export function listMaterials(root: Object3D): MaterialInfo[] {
  return [...materialKeys(root)].flatMap(([m, key]) =>
    paintable(m)
      ? [
          {
            key,
            hex: `#${m.color.getHexString()}`,
            map: m.map ?? null,
            ...(finished(m) ? { rough: m.roughness, metal: m.metalness } : {}),
          },
        ]
      : [],
  );
}

/** A material a light can make glow: it has an emissive colour and strength (standard and physical materials, what glTF files load as). */
export type GlowMaterial = Material & {
  emissive: Color;
  emissiveIntensity: number;
  emissiveMap?: Texture | null;
};
const glowing = (m: Material): m is GlowMaterial => 'emissive' in m && m.emissive instanceof Color;

const BLACK = new Color(0, 0, 0);

/** One material a light could make glow: its key, its own base colour (`#rrggbb`) and whether the file already marks it emissive (a lit bulb, an LED strip). */
export type GlowCandidate = { key: string; hex: string; emissive: boolean };

export function listGlowCandidates(root: Object3D): GlowCandidate[] {
  return [...materialKeys(root)].flatMap(([m, key]) =>
    glowing(m)
      ? [
          {
            key,
            hex: paintable(m) ? `#${m.color.getHexString()}` : '#808080',
            emissive: m.emissiveIntensity > 0 && (!m.emissive.equals(BLACK) || !!m.emissiveMap),
          },
        ]
      : [],
  );
}

/** What recolours one placed copy: swaps its meshes to private clones of the materials it paints, skins (or makes glow), and gives them back when told. */
export type Tinter = {
  /**
   * Paint the copy with `tint` and dress it in `skin` (a material with neither goes back to the shared one). `loaded` holds the pictures of the skin references
   * that have arrived (by `SkinMaterial.tex`): a skin whose picture is not there yet, or never comes, keeps the material's own pictures. Cheap: once the
   * clones exist, a repeat, turn, offset or colour change writes numbers only.
   */
  set(
    tint: ItemTint | undefined,
    skin?: ItemSkin,
    loaded?: ReadonlyMap<string, SkinTextures>,
    surface?: ItemSurface,
  ): void;
  /** Give every mesh its shared material back and free the clones (their pictures stay: those belong to the model and the texture registry). */
  dispose(): void;
  /** The copy's own clones of the materials named in `glow`: the lamp's colour and level are written into them every frame (src/features/devices/application/use-item-frame.ts). */
  glow: readonly GlowMaterial[];
};

type Slot = {
  key: string;
  base: Material;
  users: { mesh: Mesh; at: number }[];
  clone?: Material;
  /** A glowing material: its clone is made at once and kept until the copy goes. */
  lit: boolean;
  /** What the clone wears as a skin, when it does. */
  worn?: Worn;
  /** What the clone was last tweaked to by the Surface sliders. */
  tweaked?: SurfaceTweak;
};

const assign = (users: Slot['users'], m: Material) => {
  for (const { mesh, at } of users) {
    if (Array.isArray(mesh.material)) mesh.material[at] = m;
    else mesh.material = m;
  }
};

/** A material with glTF's roughness and metalness factors (standard and physical). */
type Finished = Material & { roughness: number; metalness: number };
const finished = (m: Material): m is Finished =>
  typeof (m as Finished).roughness === 'number' && typeof (m as Finished).metalness === 'number';

/** Write the owner's roughness and metalness into the slot's clone (numbers only); a field tweaked before and not now goes back to the base material's factor (a skin's own roughness stays). */
function setFinish(s: Slot, tweak: SurfaceTweak | undefined) {
  const { clone, base } = s;
  if (clone && finished(clone) && finished(base)) {
    if (tweak?.rough !== undefined) clone.roughness = tweak.rough;
    else if (s.tweaked?.rough !== undefined) clone.roughness = base.roughness;
    if (tweak?.metal !== undefined) clone.metalness = tweak.metal;
    else if (s.tweaked?.metal !== undefined) clone.metalness = base.metalness;
  }
  s.tweaked = tweak;
}

/**
 * Per-copy recolouring without extra draw calls or pictures: copies of one model share their materials, so the copy that is painted gets its own
 * clone of each painted material (a clone shares the pictures and the shader program, so nothing is uploaded or compiled again) and the
 * unpainted copies keep using the shared ones. Meshes and draw calls are the same as before. `keys` is `materialKeys` of the model's template.
 * A model light also gets its own clone of each material named in `glow`, made once, for the light to drive.
 */
export function createTinter(
  copy: Object3D,
  keys: Map<Material, string>,
  glow: readonly string[] = [],
): Tinter {
  const slots = new Map<Material, Slot>();
  copy.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    materialsOf(o).forEach((m, at) => {
      const key = keys.get(m);
      const lit = key !== undefined && glow.includes(key) && glowing(m);
      if (key === undefined || (!lit && !paintable(m))) return;
      const slot = slots.get(m) ?? { key, base: m, users: [], lit };
      slot.users.push({ mesh: o, at });
      slots.set(m, slot);
    });
  });

  const own = (s: Slot): Material => {
    if (!s.clone) {
      s.clone = s.base.clone();
      if (s.base.defines) s.clone.defines = { ...s.base.defines }; // three's copy() resets the defines: keep the specular gain of a metal or a pane (model-metal.utils.ts)
      assign(s.users, s.clone);
    }
    return s.clone;
  };
  const unwear = (s: Slot) => {
    if (s.clone && s.worn) undressSkin(s.clone, s.base, s.worn);
    s.worn = undefined;
  };
  const free = (s: Slot) => {
    if (!s.clone) return;
    assign(s.users, s.base);
    if (s.worn) disposeWorn(s.worn);
    s.worn = undefined;
    s.tweaked = undefined;
    s.clone.dispose();
    s.clone = undefined;
  };
  const release = (s: Slot) => {
    if (!s.lit) return free(s);
    unwear(s);
    setFinish(s, undefined);
    if (s.clone && paintable(s.clone) && paintable(s.base)) s.clone.color.copy(s.base.color); // a glowing clone stays, in its own colour again
  };
  const glowMats: GlowMaterial[] = []; // filled by the first `set` (a clone made while rendering could be undone by the cleanup of the tinter it replaces)
  return {
    glow: glowMats,
    set(tint, skin, loaded, surface) {
      for (const s of slots.values()) {
        if (s.lit && !s.clone) glowMats.push(own(s) as GlowMaterial);
        const hex = paintable(s.base) ? tintFor(tint, s.key) : undefined;
        const wanted = skinFor(skin, s.key);
        const textures = wanted && skinnable(s.base) ? loaded?.get(wanted.tex) : undefined;
        const tweak = surfaceFor(surface, s.key);
        if (!hex && !textures && !tweak) {
          release(s);
          continue;
        }
        const clone = own(s);
        if (wanted && textures) {
          s.worn = wearSkin(clone, s.base, wanted, textures, hex, s.worn);
        } else {
          unwear(s);
          if (hex && paintable(clone) && paintable(s.base))
            clone.color.copy(tintedColour(s.base.color, !!s.base.map, hex));
        }
        setFinish(s, tweak);
      }
    },
    dispose() {
      for (const s of slots.values()) free(s);
    },
  };
}
