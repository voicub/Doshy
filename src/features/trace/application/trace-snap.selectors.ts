import { useStore } from '@/features/plans/application/plans.store';
import { imageToPlan, planToImage } from '@/features/trace/domain/trace-geom.utils';
import { snapToEdges } from '@/features/trace/domain/trace-edges.utils';
import { nearestPoint, snapPoints } from '@/features/trace/domain/trace-suggest.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { useTraceUi } from './trace-ui.store';

let cache: { from: unknown; trace: unknown; points: Pt[] } | null = null;

/**
 * Where a wall being drawn locks onto the floor plan image within `reach` metres: first the wall suggestions (their ends and crossings), then, when
 * snapping to the picture's lines is on, the straight lines found in it (their crossings, else the nearest point of a line). Null when neither applies
 * or no picture is showing. The suggestion points are worked out once per list and picture, not on every pointer move.
 */
export function traceSnapPoint(p: Pt, reach: number, skip?: (q: Pt) => boolean): Pt | null {
  const { suggestions, suggestionsFor, edges, edgesFor, edgeSnap } = useTraceUi.getState();
  const trace = useStore.getState().plan.trace;
  if (!trace || trace.hidden) return null;
  if (suggestionsFor === trace.resourceId && suggestions.length) {
    if (!cache || cache.from !== suggestions || cache.trace !== trace)
      cache = { from: suggestions, trace, points: snapPoints(suggestions, trace) };
    const point = nearestPoint(cache.points, p, reach, skip);
    if (point) return point;
  }
  if (!edgeSnap || edgesFor !== trace.resourceId || !edges.length) return null;
  const hit = snapToEdges(planToImage(trace, p), edges, reach / trace.scale);
  const q = hit && imageToPlan(trace, hit.pt);
  return q && !skip?.(q) ? q : null;
}
