import { FLOORS, FLOOR_KINDS } from '@/features/polyhaven/domain/materials.utils';
import type { FloorKind } from './plan.model';

/** Default floor tint per floor kind (new rooms and "change floor type" use it). The tints and the named paint colours live in src/features/polyhaven/domain/materials.utils.ts. */
export const FLOOR_COLORS = Object.fromEntries(
  FLOOR_KINDS.map((k) => [k, FLOORS[k].color]),
) as Record<FloorKind, string>;
