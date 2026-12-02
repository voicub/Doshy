'use client';
import { useEffect } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { parsedFromLines } from '@/features/floor-import/domain/import-prepare.utils';
import TracePanel from '@/features/trace/presentation/trace-panel';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import FloorImportExtras, {
  FloorImportReview,
} from '@/features/floor-import/presentation/floor-import-sections';

/** The floor plan panel: the trace picture tools with the drawing import (review on top, file box and north below) handed in as slots. */
export default function FloorPlanPanel({ onClose }: { onClose: () => void }) {
  useEffect(() => () => useFloorImport.getState().clear(), []); // closing the panel ends the preview
  const placing = useFloorImport(
    (s) => s.matchPts !== null || (s.northPts !== null && s.northPts.length < 2),
  );
  // the straight lines of the picture become a drawing to snap the plan's walls to (the review shows what would move)
  const onLines = (lines: { a: Pt; b: Pt }[]) =>
    useFloorImport
      .getState()
      .start(
        parsedFromLines(lines),
        'Lines in the picture',
        null,
        activeLevelId(useStore.getState()),
        true,
      );
  return (
    <TracePanel
      onClose={onClose}
      review={<FloorImportReview />}
      extra={<FloorImportExtras />}
      hide={placing}
      onLines={onLines}
    />
  );
}
