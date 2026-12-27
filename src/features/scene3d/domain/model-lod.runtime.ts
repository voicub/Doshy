import { Sphere, Vector3, type Frustum, type Object3D } from 'three';
import {
  lodLevel,
  pixelsPerMetre,
  sphereDiameterPx,
  type LodLevel,
  type LodPolicy,
} from './screen-lod.utils';

/**
 * The placed copies of imported models that are drawn at a level of detail chosen by their size on the screen. A copy registers itself (`registerLod`) with its near
 * and far groups; `updateLod` runs from the scene's frame loop, decides each copy's level from its projected size (with hysteresis) and shows exactly one of its
 * two groups, or neither for a speck. Nothing is allocated per copy per call.
 */
export type LodCopy = {
  modelId: string;
  /** The copy's root: its world matrix places it, its own and its parents' `visible` say whether a storey shows it. */
  root: Object3D;
  near: Object3D | null;
  far: Object3D | null;
  /** The copy's bounding sphere in its own space. */
  center: Vector3;
  radius: number;
  level: LodLevel;
  /** Drawn at all: on a shown storey and inside the camera's frustum. */
  shown: boolean;
  /** Not decided yet: its world matrix may still be the identity, so the first decision reads the whole chain. */
  fresh: boolean;
};

export type LodView = {
  camera: { ortho: true; zoom: number } | { ortho: false; fovDeg: number; viewportH: number };
  eye: Vector3;
  frustum: Frustum;
};

const copies = new Set<LodCopy>();
let version = 0;

/** Registers a copy; the returned function takes it out again. */
export function registerLod(copy: Omit<LodCopy, 'level' | 'shown' | 'fresh'>): () => void {
  const entry: LodCopy = { ...copy, level: 'near', shown: true, fresh: true };
  apply(entry, 'near'); // a scene without the driver (a guest page) draws the full level only
  copies.add(entry);
  version++;
  return () => {
    copies.delete(entry);
    version++;
  };
}

/** Changes whenever a copy comes or goes, so the driver knows to decide again even when the camera did not move. */
export const lodVersion = (): number => version;

/** What every copy is doing now: the model, the level it is drawn at, and whether any of it is drawn. */
export function lodReport(): { modelId: string; level: LodLevel; shown: boolean }[] {
  return [...copies].map((c) => ({ modelId: c.modelId, level: c.level, shown: c.shown }));
}

/** Is the object and every parent of it visible? (a hidden storey hides its pieces.) */
function shownIn(o: Object3D): boolean {
  for (let n: Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

const sphere = new Sphere();
const scale = new Vector3();

/**
 * Shows the group of the level (the one group a file without levels has is its "near"); a speck hides both. Eco and Low keep only the far group (`instanceOf`
 * takes the near one out of the copy): a copy with only a far group draws it whenever it is not a speck.
 */
function apply(c: LodCopy, level: LodLevel) {
  if (c.near) c.near.visible = level === 'near' || (level === 'far' && !c.far);
  if (c.far) c.far.visible = level === 'far' || (level === 'near' && !c.near);
}

/**
 * Decides every registered copy and applies it. `policy` is the tier's (`TIER_LOD`). Returns true when any copy changed level or on-screen state (the caller then asks
 * for a frame and refreshes the budget meter).
 */
export function updateLod(view: LodView, policy: LodPolicy): boolean {
  let changed = false;
  for (const c of copies) {
    if (c.fresh) {
      c.root.updateWorldMatrix(true, false);
      c.fresh = false;
    }
    const m = c.root.matrixWorld;
    sphere.center.copy(c.center).applyMatrix4(m);
    scale.setFromMatrixScale(m);
    sphere.radius = c.radius * Math.max(scale.x, scale.y, scale.z);
    const onScreen = shownIn(c.root) && view.frustum.intersectsSphere(sphere);
    const px = sphereDiameterPx(
      sphere.radius,
      pixelsPerMetre(view.camera, view.eye.distanceTo(sphere.center)),
    );
    const level = lodLevel(px, c.level, policy, !!c.far && !!c.near);
    if (level !== c.level || onScreen !== c.shown) changed = true;
    c.level = level;
    c.shown = onScreen;
    apply(c, level);
  }
  return changed;
}
