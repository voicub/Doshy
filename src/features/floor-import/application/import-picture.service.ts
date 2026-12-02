import { getInjection } from '@/core/di/container';
import '@/features/trace/domain/trace.module';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { ITraceImportService } from '@/features/trace/domain/trace-import.service.interface';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';
import { withTrace } from '@/features/trace/domain/trace.utils';

const MARGIN = 2; // metres of room around the plan when the picture is fitted to it
const EMPTY_VIEW = { x: -6, y: -4, w: 12, h: 8 };

/** A picture chosen in the import box goes the same way as in "Choose a picture": stored, fitted to the plan, set as the plan's floor plan image in one undo step. Returns the plain-word problem, or null. */
export async function importPicture(file: File): Promise<string | null> {
  const b = planBounds(useStore.getState().plan);
  const view = b
    ? {
        x: b.x0 - MARGIN,
        y: b.y0 - MARGIN,
        w: b.x1 - b.x0 + 2 * MARGIN,
        h: b.y1 - b.y0 + 2 * MARGIN,
      }
    : EMPTY_VIEW;
  const got = await getInjection<ITraceImportService>(TRACE_TYPES.ImportService).importFile(
    file,
    view,
  );
  if (!got.ok) return got.message;
  useStore.getState().editPlan((p) => withTrace(p, got.trace));
  return null;
}
