import { PerspectiveCamera, Vector3, type Camera, type Object3D } from 'three';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';

const pos = new Vector3();
const rel = new Vector3();
const fwd = new Vector3();
const ndc = new Vector3();

/** True while the object and every parent is visible (a piece sunk away in Room mode or cut with its wall is not worth a step). */
export function shown(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export type View = { onScreen: boolean; dist: number; px: number };

/**
 * Where a curtain is for the camera: whether its middle is on screen, how far it is from the view (an orthographic camera sits far away, so it is the distance from the
 * line the camera looks along; a perspective camera, the walker's eyes, the distance to the camera) and how tall it is on screen in pixels. Writes into `out`.
 */
export function viewOf(
  camera: Camera,
  o: Object3D,
  height: number,
  screenH: number,
  out: View,
): View {
  o.getWorldPosition(pos);
  pos.y += height / 2;
  rel.copy(pos).sub(camera.position);
  if (isOrtho(camera)) {
    camera.getWorldDirection(fwd);
    out.dist = rel.sub(fwd.multiplyScalar(rel.dot(fwd))).length();
    out.px = height * camera.zoom;
  } else {
    out.dist = rel.length();
    const fov = (camera instanceof PerspectiveCamera ? camera.fov : 50) * (Math.PI / 180);
    out.px = (height * screenH) / (2 * Math.tan(fov / 2) * Math.max(out.dist, 0.1));
  }
  ndc.copy(pos).project(camera);
  out.onScreen = Math.abs(ndc.x) <= 1.15 && Math.abs(ndc.y) <= 1.15 && ndc.z >= -1 && ndc.z <= 1;
  return out;
}
