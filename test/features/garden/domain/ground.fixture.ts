import type { GroundArea, GroundPath } from '@/features/plans/domain/plan.model';

/** A 4 x 3 m lawn at the plan origin. */
export const makeGroundArea = (overrides: Partial<GroundArea> = {}): GroundArea => ({
  id: 'a1',
  kind: 'grass',
  x: 0,
  y: 0,
  w: 4,
  h: 3,
  ...overrides,
});

/** A 1 m wide gravel path along the x axis, 4 m long. */
export const makeGroundPath = (overrides: Partial<GroundPath> = {}): GroundPath => ({
  id: 'p1',
  kind: 'gravel',
  width: 1,
  points: [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
  ],
  ...overrides,
});
