// Where the camera goes when a rack is opened: in front of it (or behind it for the rear view), zoomed so the rack fills about 70 percent of the free height. The camera is
// the scene's isometric orthographic one (src/features/scene3d/presentation/rig.tsx): it turns about its target and keeps its elevation, so only the azimuth, the target and the
// zoom (pixels per metre) are solved. Pure.
import { viewAxes, type Inset } from '@/features/plans/domain/room-isolate.utils';

const DEG = Math.PI / 180;

/** Share of the free height the rack fills, and of the free width it may fill. */
export const FILL_H = 0.7;
export const FILL_W = 0.9;
/** An embedded rack view (a wall rack is about half a metre across) may zoom much closer than the scene's own 220 px per metre, so the rack fills the card. */
export const PINNED_RACK_MAX_ZOOM = 1500;

type V3 = [number, number, number];
export type RackBox = {
  x: number;
  y: number;
  rot: number;
  elev?: number;
  w: number;
  d: number;
  h: number;
};

/** The camera azimuth (degrees, 0..360, round y from +z) that looks at the rack's front (or rear): the camera stands where the face points. */
export function faceAzimuth(rot: number, face: 'front' | 'rear'): number {
  return (((-rot + (face === 'rear' ? 180 : 0)) % 360) + 360) % 360;
}

/** The camera target and zoom that frame the rack seen from `azimuth` and `elevation` (degrees) inside a viewport of `width` x `height` px of which `inset` is covered. */
export function rackFraming(
  b: RackBox,
  o: {
    azimuth: number;
    elevation: number;
    width: number;
    height: number;
    inset: Inset;
    shiftBy?: Inset;
    minZoom: number;
    maxZoom: number;
  },
): { target: V3; zoom: number } {
  const { right, up } = viewAxes(o.azimuth, o.elevation);
  const c = Math.cos(-b.rot * DEG);
  const s = Math.sin(-b.rot * DEG);
  const y0 = b.elev ?? 0;
  const centre: V3 = [b.x, y0 + b.h / 2, b.y];
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const lx of [-b.w / 2, b.w / 2])
    for (const lz of [-b.d / 2, b.d / 2])
      for (const dy of [-b.h / 2, b.h / 2]) {
        // item frame to world: a turn about y by -rot (see ItemMesh)
        const d: V3 = [lx * c + lz * s, dy, -lx * s + lz * c];
        const u = d[0] * right[0] + d[1] * right[1] + d[2] * right[2];
        const v = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
  const i = o.inset;
  const freeW = Math.max(1, o.width - i.left - i.right);
  const freeH = Math.max(1, o.height - i.top - i.bottom);
  const zoom = Math.min(
    o.maxZoom,
    Math.max(
      o.minZoom,
      Math.min(
        (freeH * FILL_H) / Math.max(v1 - v0, 0.05),
        (freeW * FILL_W) / Math.max(u1 - u0, 0.05),
      ),
    ),
  );
  // the rack's own centre goes to the middle of the free area, as in frameRects (room-isolate.utils.ts)
  const sh = o.shiftBy ?? i; // the compact layouts move the picture by a view offset already (live-inset.tsx): only what that left uncovered shifts the target
  const du = (u0 + u1) / 2 - (sh.left - sh.right) / 2 / zoom;
  const dv = (v0 + v1) / 2 + (sh.top - sh.bottom) / 2 / zoom;
  return {
    target: [
      centre[0] + right[0] * du + up[0] * dv,
      centre[1] + right[1] * du + up[1] * dv,
      centre[2] + right[2] * du + up[2] * dv,
    ],
    zoom,
  };
}
