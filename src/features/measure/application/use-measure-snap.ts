import { useMemo } from 'react';
import { planGrid } from '@/features/plan-editor/domain/plan-point.utils';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';
import { snapPoint, snapPoints, type Snapped } from '@/features/measure/domain/measure-snap.utils';

const SNAP_PX = 10; // a mouse locks onto a corner this many screen pixels away
const SNAP_PX_TOUCH = 18; // a finger cannot aim better than this

/** A click's snap: corners, wall ends and room corners within a few pixels, else the grid (Shift: coarser), and Alt means exactly there. */
export function useSnap(plan: Plan, px: number, touch: number) {
  const pts = useMemo(() => snapPoints(plan.walls, plan.rooms), [plan.walls, plan.rooms]);
  return (raw: Pt, e: { altKey: boolean; shiftKey: boolean }): Snapped =>
    snapPoint(raw, pts, {
      radius: Math.max(0.05, (touch > 1 ? SNAP_PX_TOUCH : SNAP_PX) * px),
      grid: planGrid(e),
      free: e.altKey,
    });
}
