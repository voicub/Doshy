import { useStore } from '@/features/plans/application/plans.store';
import { nearestPoint, snapPoints } from '@/features/trace/domain/trace-suggest.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { useTraceUi } from './trace-ui.store';

let cache: { from: unknown; trace: unknown; points: Pt[] } | null = null;

/**
 * Where a wall being drawn locks onto the wall suggestions (their ends and crossings) within `reach` metres: null when there are no suggestions
 * for the picture on show. The points are worked out once per list and picture, not on every pointer move.
 */
export function traceSnapPoint(p: Pt, reach: number, skip?: (q: Pt) => boolean): Pt | null {
  const { suggestions, suggestionsFor } = useTraceUi.getState();
  const trace = useStore.getState().plan.trace;
  if (!trace || trace.hidden || suggestionsFor !== trace.resourceId || !suggestions.length)
    return null;
  if (!cache || cache.from !== suggestions || cache.trace !== trace)
    cache = { from: suggestions, trace, points: snapPoints(suggestions, trace) };
  return nearestPoint(cache.points, p, reach, skip);
}
