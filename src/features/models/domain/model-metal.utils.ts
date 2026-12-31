import { Mesh, type Material, type Object3D } from 'three';
import { specGainOf, withSpecGain } from '@/features/scene3d/domain/spec-env.utils';

/**
 * What a tier does to the metal and glass of an imported model, once, when the template is read; the materials are shared by every copy.
 * - `cap` (Eco, no environment at all): a metal lit only by the sun and the hemisphere fill has no diffuse part and almost nothing to mirror, so a chrome tap or a steel
 *   handle would draw black. The metalness factor is capped, so such a part reads as dark satin metal. The original factor is kept on the material and comes back at another tier.
 * - `plain` (Light, the cheap studio environment): the model as its file says, as it always was.
 * - `gain` (the painted sky, Balanced and up): metals and see-through glass get the specular gain of the catalog's (src/features/scene3d/domain/spec-env.utils.ts), so steel
 *   mirrors the sky at its real brightness and not the dim one the shadows need for their fill.
 */
export const BASIC_METAL_CAP = 0.35;
const KEPT = 'pbrMetal';
const GAIN = 'SPEC_ENV_GAIN';
/** A see-through material at most this rough is a pane. */
const PANE_ROUGH = 0.25;

type Surfaced = Material & {
  metalness: number;
  roughness: number;
  userData: { [KEPT]?: number };
};
const surfaced = (m: Material): m is Surfaced =>
  typeof (m as Surfaced).metalness === 'number' && typeof (m as Surfaced).roughness === 'number';

/** The gain of a material at this tier (the metal is judged by its factor before any cap). */
function gainOf(m: Surfaced, metal: number): number {
  const pane = m.transparent && m.roughness <= PANE_ROUGH;
  return specGainOf({ metal, clearcoat: 0 }, pane);
}

export type MetalMode = 'cap' | 'plain' | 'gain';

/** Settles every material under `root` for the tier. Idempotent. Returns how many materials changed. */
export function settleMetal(root: Object3D, mode: MetalMode): number {
  const seen = new Set<Surfaced>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      if (surfaced(m)) seen.add(m);
  });
  let changed = 0;
  for (const m of seen) {
    const metal = m.userData[KEPT] ?? m.metalness;
    const want = mode === 'gain' ? gainOf(m, metal) : 1;
    const have = Number(m.defines?.[GAIN] ?? 1);
    let touched = false;
    if (mode === 'cap' && m.userData[KEPT] === undefined && m.metalness > BASIC_METAL_CAP) {
      m.userData[KEPT] = m.metalness;
      m.metalness = BASIC_METAL_CAP;
      touched = true;
    } else if (mode !== 'cap' && m.userData[KEPT] !== undefined) {
      m.metalness = m.userData[KEPT];
      delete m.userData[KEPT];
      touched = true;
    }
    if (want !== have) {
      if (want === 1) {
        if (m.defines) delete m.defines[GAIN];
        m.needsUpdate = true;
      } else withSpecGain(m, want);
      touched = true;
    }
    if (touched) changed++;
  }
  return changed;
}
