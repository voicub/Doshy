import { Color, Mesh, type Material, type Object3D, type Texture } from 'three';
import { tintFor, MAX_TINT_KEY, type ItemTint } from './model-tint.utils';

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
};

export function listMaterials(root: Object3D): MaterialInfo[] {
  return [...materialKeys(root)].flatMap(([m, key]) =>
    paintable(m) ? [{ key, hex: `#${m.color.getHexString()}`, map: m.map ?? null }] : [],
  );
}

/** What recolours one placed copy: swaps its meshes to private clones of the materials it paints, and gives them back when told. */
export type Tinter = {
  /** Paint the copy with `tint` (a material without a colour goes back to the shared one). Cheap: only colours change once the clones exist. */
  set(tint: ItemTint | undefined): void;
  /** Give every mesh its shared material back and free the clones (their pictures stay: those belong to the model). */
  dispose(): void;
};

type Slot = {
  key: string;
  base: Paintable;
  users: { mesh: Mesh; at: number }[];
  clone?: Paintable;
};

const assign = (users: Slot['users'], m: Material) => {
  for (const { mesh, at } of users) {
    if (Array.isArray(mesh.material)) mesh.material[at] = m;
    else mesh.material = m;
  }
};

/**
 * Per-copy recolouring without extra draw calls or pictures: copies of one model share their materials, so the copy that is painted gets its own
 * clone of each painted material (a clone shares the pictures and the shader program, so nothing is uploaded or compiled again) and the
 * unpainted copies keep using the shared ones. Meshes and draw calls are the same as before. `keys` is `materialKeys` of the model's template.
 */
export function createTinter(copy: Object3D, keys: Map<Material, string>): Tinter {
  const slots = new Map<Material, Slot>();
  copy.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    materialsOf(o).forEach((m, at) => {
      const key = keys.get(m);
      if (key === undefined || !paintable(m)) return;
      const slot = slots.get(m) ?? { key, base: m, users: [] };
      slot.users.push({ mesh: o, at });
      slots.set(m, slot);
    });
  });

  const release = (s: Slot) => {
    if (!s.clone) return;
    assign(s.users, s.base);
    s.clone.dispose();
    s.clone = undefined;
  };
  return {
    set(tint) {
      for (const s of slots.values()) {
        const hex = tintFor(tint, s.key);
        if (!hex) {
          release(s);
          continue;
        }
        if (!s.clone) {
          s.clone = s.base.clone() as Paintable;
          assign(s.users, s.clone);
        }
        s.clone.color.copy(tintedColour(s.base.color, !!s.base.map, hex));
      }
    },
    dispose() {
      for (const s of slots.values()) release(s);
    },
  };
}
