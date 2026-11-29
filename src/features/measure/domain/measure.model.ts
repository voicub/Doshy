import type { Pt } from '@/features/plans/domain/plan.model';

/** What the Measure tool is measuring. */
export type MeasureMode = 'distance' | 'room' | 'area' | 'fit';

/** A polygon the Area mode closed: session only, like the kept distances. */
export type Area = { id: string; level: string; pts: Pt[] };
