import { Vector3, type Camera, type Object3D } from 'three';
import { explodedNow } from '@/core/lib/exploded.store';
import { roomIdAt } from '@/features/plans/domain/rooms.utils';
import { markerInZone, type Zone } from '@/features/plans/domain/room-isolate.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { Anchor } from '@/features/scene3d/domain/declutter.utils';
import { occluded, type Slab } from '@/features/scene3d/domain/occlusion.utils';
import {
  CENTERED,
  CULL_MARGIN,
  OPEN_PRIORITY,
  STEM,
} from '@/features/scene3d/domain/declutter-marker.constants';
import { entries, ui, type Entry } from './declutter-markers.registry';

const P = new Vector3();
const DIR = new Vector3();

/** What one frame's marker pass reads: the camera, the view, the sight line and the walls to test it against. */
export type Gather = {
  cam: Camera;
  W: number;
  H: number;
  plan: Plan;
  focusRoom: string | null;
  declutter: boolean;
  zoomedIn: boolean;
  minPx: number;
  dotPx: number;
  zone: Zone | undefined;
  ov: Sight;
  slabs: Slab[];
  items: Entry[];
  anch: Anchor[];
};
/** The sight line toward the camera, and which walls it was tested against. */
export type Sight = { v: number; tx: number; ty: number; tz: number; slabs: Slab[] | null };

/** Whether marker `e` is in sight (its storey shown, in the isolated room, not behind a wall, in front of the camera); when it is, its projected position is left in `P`. */
export function projectIfShown(e: Entry, o: Object3D, g: Gather): boolean {
  const { cam, plan, declutter, zone, ov, slabs } = g;
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false; // a hidden storey takes its labels with it
  P.setFromMatrixPosition(o.matrixWorld);
  if (!(
    Math.abs(P.x - e.wx) <= 0.005 &&
    Math.abs(P.y - e.wy) <= 0.005 &&
    Math.abs(P.z - e.wz) <= 0.005
  )) {
    ((e.wx = P.x), (e.wy = P.y), (e.wz = P.z));
    e.room = roomIdAt(plan, P.x, P.z, P.y);
    e.occV = -1;
  }
  if (zone && !markerInZone(zone, P.x, P.y, P.z)) return false; // Room mode: only the isolated room's labels
  if (declutter && !zone && !explodedNow() && !e.alert && e.kind !== 'chip') {
    // behind a wall as seen from the camera: not drawn (alerts and room names always are). The exploded view lifts the walls away from the slabs this tests against: it skips the test
    if (e.occV !== ov.v)
      ((e.occ = occluded(P.x, P.y, P.z, ov.tx, ov.ty, ov.tz, slabs)), (e.occV = ov.v));
    if (e.occ) return false;
  }
  P.project(cam);
  return P.z <= 1 && P.z >= -1;
}

/** Projects every marker, culls the ones out of sight and fills `items` / `anch` with the rest; true when any marker moved, resized or changed class. */
export function gatherAnchors(g: Gather): boolean {
  const { W, H, focusRoom, declutter, zoomedIn, minPx, dotPx, items, anch } = g;
  let dirty = false;
  for (const e of entries) {
    const was = e.inView;
    e.inView = false;
    e.seen = false;
    const o = e.obj;
    if (!o) continue;
    const shown = projectIfShown(e, o, g);
    const sx = (P.x * 0.5 + 0.5) * W;
    const sy = (-P.y * 0.5 + 0.5) * H;
    if (
      !shown ||
      sx < -CULL_MARGIN ||
      sx > W + CULL_MARGIN ||
      sy < -CULL_MARGIN ||
      sy > H + CULL_MARGIN
    ) {
      if (was) dirty = true;
      continue;
    }
    e.inView = true;
    const group = e.group ?? e.room;
    const open = ui.open === e.id;
    const calm = e.dotColor !== undefined && !e.alert;
    const dotted = declutter && calm && !(zoomedIn || open || (!!focusRoom && group === focusRoom));
    const centered = dotted || CENTERED.includes(e.kind);
    const w = dotted ? dotPx : Math.max(e.w, minPx);
    const h = dotted ? dotPx : Math.max(e.h, minPx);
    const ny = centered ? sy : sy - STEM - e.h / 2;
    const prio = open ? OPEN_PRIORITY : e.priority;
    const a = e.anchor;
    const opened = open && e.dotColor !== undefined;
    if (
      !was ||
      dotted !== e.cDot ||
      opened !== e.cOpen ||
      Math.abs(sx - a.ax) > 0.05 ||
      Math.abs(sy - a.ay) > 0.05 ||
      Math.abs(ny - a.y) > 0.05 ||
      w !== a.w ||
      h !== a.h ||
      prio !== a.priority ||
      group !== a.group ||
      e.w !== e.lw ||
      e.h !== e.lh
    )
      dirty = true;
    e.cDot = dotted;
    e.cOpen = opened;
    e.lw = e.w;
    e.lh = e.h;
    e.seen = true;
    a.x = sx;
    a.y = ny;
    a.ax = sx;
    a.ay = sy;
    a.w = w;
    a.h = h;
    a.fw = dotted ? Math.max(e.w, minPx) : undefined;
    a.fh = dotted ? Math.max(e.h, minPx) : undefined;
    a.priority = prio;
    a.group = group;
    a.alert = e.alert;
    items.push(e);
    anch.push(a);
  }
  return dirty;
}

/** The sight line toward the camera (opposite its view direction): bumps `ov.v` when the camera turned or the walls to test against changed. */
export function trackSight(ov: Sight, cam: Camera, slabs: Slab[]) {
  cam.getWorldDirection(DIR);
  if (
    Math.abs(ov.tx + DIR.x) + Math.abs(ov.ty + DIR.y) + Math.abs(ov.tz + DIR.z) > 1e-4 ||
    ov.slabs !== slabs
  ) {
    ((ov.tx = -DIR.x), (ov.ty = -DIR.y), (ov.tz = -DIR.z), (ov.slabs = slabs));
    ov.v++;
  }
}
