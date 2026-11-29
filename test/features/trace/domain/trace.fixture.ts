import type { Trace } from '@/features/plans/domain/design-types.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { Seg } from '@/features/trace/domain/trace-detect.utils';
import type { Suggestion } from '@/features/trace/application/trace-ui.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

export const TRACE_ID = 'trace-0123456789abcdef01234567';

/** A 800 x 600 px picture, 1 cm per pixel, unturned, centred on the origin (so image pixel (400, 300) is plan (0, 0)). */
export const makeTrace = (overrides: Partial<Trace> = {}): Trace => ({
  resourceId: TRACE_ID,
  w: 800,
  h: 600,
  x: 0,
  y: 0,
  scale: 0.01,
  rotation: 0,
  opacity: 0.5,
  locked: false,
  ...overrides,
});

/** A horizontal stroke 4 m long (400 px at 1 cm per pixel) through the picture's centre unless moved. */
export const makeSeg = (overrides: Partial<Seg> = {}): Seg => ({
  x1: 200,
  y1: 300,
  x2: 600,
  y2: 300,
  t: 6,
  ...overrides,
});

export const makeSuggestion = (id: number, overrides: Partial<Seg> = {}): Suggestion => ({
  ...makeSeg(overrides),
  id,
});

/** A plan that carries `trace` (the default picture) and no walls. */
export const makeTracedPlan = (overrides: Partial<Plan> = {}, trace: Trace = makeTrace()): Plan =>
  makePlan({ trace, ...overrides });
