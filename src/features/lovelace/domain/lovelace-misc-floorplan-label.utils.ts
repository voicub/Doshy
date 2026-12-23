import type { PlanPoint } from '@/features/lovelace/domain/lovelace-misc-floorplan.utils';

// Keeping a room's name readable: a marker standing on the label's spot would hide it, so the label moves to the nearest free spot beside the marker.

/** A marker on the plan: its centre in plan units and its half size in px. */
export type LabelObstacle = { x: number; y: number; halfW: number; halfH: number };

const GAP_PX = 2;

/**
 * The spot for a label (centre in plan units, `w` by `h` px on screen, `scale` px per plan unit): where it is when no marker covers it, else above, below, left or right of the
 * marker that does (the first free spot inside the plan), else null (the label has no free spot and is left out rather than drawn over something).
 */
export function clearLabel(
  at: PlanPoint,
  size: { w: number; h: number },
  obstacles: readonly LabelObstacle[],
  plan: { width: number; height: number },
  scale: number,
): PlanPoint | null {
  if (!(scale > 0)) return at;
  const hits = (p: PlanPoint): LabelObstacle | undefined =>
    obstacles.find(
      (o) =>
        Math.abs(o.x - p.x) * scale < size.w / 2 + o.halfW &&
        Math.abs(o.y - p.y) * scale < size.h / 2 + o.halfH,
    );
  const inside = (p: PlanPoint): boolean =>
    p.x * scale - size.w / 2 >= 0 &&
    p.x * scale + size.w / 2 <= plan.width * scale &&
    p.y * scale - size.h / 2 >= 0 &&
    p.y * scale + size.h / 2 <= plan.height * scale;
  const hit = hits(at);
  if (!hit) return at;
  const dx = (size.w / 2 + hit.halfW + GAP_PX) / scale;
  const dy = (size.h / 2 + hit.halfH + GAP_PX) / scale;
  const tries: PlanPoint[] = [
    { x: at.x, y: hit.y - dy },
    { x: at.x, y: hit.y + dy },
    { x: hit.x - dx, y: at.y },
    { x: hit.x + dx, y: at.y },
  ];
  return tries.find((p) => inside(p) && !hits(p)) ?? null;
}
