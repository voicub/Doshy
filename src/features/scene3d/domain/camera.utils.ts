import { Vector3, type Camera, type OrthographicCamera } from 'three';

/** The scene camera is orthographic (zoom = pixels per metre); this narrows the generic `Camera` the store hands out. */
export const isOrtho = (c: Camera): c is OrthographicCamera =>
  'isOrthographicCamera' in c && c.isOrthographicCamera === true;

const DEG = 180 / Math.PI;
const dir = new Vector3();
/** The horizontal direction a camera sits in, as an azimuth in degrees round y from +z (the default isometric camera: 45). Orthographic or not, it only needs where the camera looks. */
export function cameraAzimuth(camera: Camera): number {
  camera.getWorldDirection(dir); // where the camera looks; it sits on the opposite side
  return Math.atan2(-dir.x, -dir.z) * DEG;
}
