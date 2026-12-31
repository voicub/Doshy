import { useMemo } from 'react';
import type { Measured, ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import type { Xform } from '@/features/floor-import/domain/import-geom.utils';
import {
  buildImport,
  type ImportOptions,
  type ImportResult,
} from '@/features/floor-import/domain/import-plan.utils';
import {
  placeMeasured,
  tidyMeasured,
  type Tidy,
  type TidySettings,
} from '@/features/floor-import/domain/import-prepare.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { useStore } from '@/features/plans/application/plans.store';
import { useFloorImport, type PlaceUi } from './floor-import.store';

export type Preview = { tidy: Tidy; placed: Measured; result: ImportResult };

export type Key = [ParsedFloor, TidySettings, PlaceUi, Xform | null, ImportOptions, Plan];
let last: { key: Key; value: Preview } | null = null;
let lastTidy: { parsed: ParsedFloor; tidy: TidySettings; value: Tidy } | null = null;

// The last answer holds the whole plan and the tidied drawing: it goes with the file (`clear`, which closing the panel calls), not at the next import.
useFloorImport.subscribe((s) => {
  if (s.parsed) return;
  last = null;
  lastTidy = null;
});

/** How many answers are held (0 after the file is cleared): the lifecycle test reads it. */
export const previewsHeld = (): number => (last ? 1 : 0) + (lastTidy ? 1 : 0);

/**
 * The drawing as it would land (tidied, turned, placed) and the plan it would make, with what changes. The panel and the plan's overlay both ask on every render, so the
 * last answer is kept by identity of its inputs; tidying (the slow part) is kept apart because it only depends on the file and a few settings, not on the sliders.
 */
export function previewFor(key: Key): Preview {
  if (last && last.key.every((k, i) => k === key[i])) return last.value;
  const [parsed, tidy, place, match, options, plan] = key;
  const tidied =
    lastTidy && lastTidy.parsed === parsed && lastTidy.tidy === tidy
      ? lastTidy.value
      : tidyMeasured(parsed, tidy);
  lastTidy = { parsed, tidy, value: tidied };
  const placed = placeMeasured(tidied.measured, { ...place, match });
  const value = { tidy: tidied, placed, result: buildImport(plan, placed, options) };
  last = { key, value };
  return value;
}

/** The preview of the file being reviewed, or null when there is none. */
export function useImportPreview(): Preview | null {
  const { parsed, tidy, place, match, options } = useFloorImport();
  const plan = useStore((s) => s.plan);
  return useMemo(
    () => (parsed && tidy ? previewFor([parsed, tidy, place, match, options, plan]) : null),
    [parsed, tidy, place, match, options, plan],
  );
}
