import { Mesh, type Material, type MeshPhysicalMaterial, type Object3D } from 'three';

/**
 * Glass that refracts (glTF `KHR_materials_transmission`, an IKEA fridge door, a washing machine porthole) costs a whole extra pass: three.js draws every opaque
 * object of the scene a second time into a picture the glass samples, so ONE such material doubles the draw calls, the triangles and the JS of every frame (measured:
 * 1916 draw calls and 309k triangles with it, 975 and 156k without, in the owner's plan on Eco). It also needs more texture units than a lit shader may have once the
 * sun and lamp shadows are counted, so it can fail to compile. The tiers that cannot afford the second pass draw such glass as plain see-through glass instead:
 * the same tint and shine, no refraction of what is behind it.
 */

/** The opacity a converted pane gets: like the catalog's own glass (`GLASS_OPACITY` in src/features/catalog/domain/part-materials.utils.ts). */
const PANE_OPACITY = 0.3;
const REAL = 'glassTransmission';

type Glassy = MeshPhysicalMaterial & { userData: { [REAL]?: number } };

const isRefracting = (m: Material): m is Glassy =>
  'transmission' in m && typeof m.transmission === 'number' && m.transmission > 0;

/** True when the material is a pane this module turned into plain glass (and can turn back). */
const converted = (m: Material): m is Glassy => typeof m.userData[REAL] === 'number';

/** True when a mesh under `root` has refracting glass, or glass this module turned plain: a model whose refraction a screen size decides (src/features/scene3d/domain/model-lod.runtime.ts). */
export function hasGlass(root: Object3D): boolean {
  let found = false;
  root.traverse((o) => {
    if (found || !(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      if (isRefracting(m) || converted(m)) found = true;
  });
  return found;
}

/**
 * Makes every transmissive material under `root` plain see-through glass (`keep` false) or gives it its transmission back (`keep` true). Idempotent, reversible
 * (the original strength is kept on the material), shared by all copies of a template (they share their materials). Returns how many materials changed.
 */
export function settleGlass(root: Object3D, keep: boolean): number {
  const seen = new Set<Material>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) seen.add(m);
  });
  let changed = 0;
  for (const m of seen) {
    if (!keep && isRefracting(m)) {
      m.userData[REAL] = m.transmission;
      m.transmission = 0;
      m.transparent = true;
      m.opacity = Math.min(m.opacity, PANE_OPACITY);
      m.depthWrite = false;
    } else if (keep && converted(m)) {
      m.transmission = m.userData[REAL] ?? 0;
      delete m.userData[REAL];
      m.transparent = false;
      m.opacity = 1;
      m.depthWrite = true;
    } else continue;
    m.needsUpdate = true;
    changed++;
  }
  return changed;
}
