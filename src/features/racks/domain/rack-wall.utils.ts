// Which walls stand between an open rack and the camera. The camera looks at the rack's front (or rear) face, so a wall crossing the strip in front of that face hides the rack;
// it is lowered while the rack is open, even when a device on it would keep it standing. Pure.
import type { Item, Pt, Wall } from '@/features/plans/domain/plan.model';

const DEG = Math.PI / 180;
/** How far in front of the face (m) a wall still hides the rack, and the margin beside it. */
const REACH = 6;
const SIDE = 0.4;

/** The part of the segment a-b (in the rack's frame) that lies inside the box, by clipping (Liang and Barsky). */
function crosses(a: Pt, b: Pt, x0: number, x1: number, z0: number, z1: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const edges: [number, number][] = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dz, a.y - z0],
    [dz, z1 - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/** Does this wall cross the strip in front of the rack's `face`? */
export function wallBlocksRack(
  wall: Pick<Wall, 'a' | 'b'>,
  rack: Item,
  face: 'front' | 'rear',
): boolean {
  const c = Math.cos(rack.rot * DEG);
  const s = Math.sin(rack.rot * DEG);
  const local = (p: Pt): Pt => {
    const dx = p.x - rack.x;
    const dy = p.y - rack.y;
    return { x: dx * c + dy * s, y: -dx * s + dy * c }; // y here is the rack's own z
  };
  const half = rack.w / 2 + SIDE;
  return face === 'front'
    ? crosses(local(wall.a), local(wall.b), -half, half, rack.d / 2, rack.d / 2 + REACH)
    : crosses(local(wall.a), local(wall.b), -half, half, -rack.d / 2 - REACH, -rack.d / 2);
}
