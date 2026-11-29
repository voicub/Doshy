import type { FloorKind, WallStyle } from '@/features/plans/domain/plan.model';

/** Cyanotype blue the plan is drawn on, and the pale line colour of everything drafted on it. */
export const PAPER = 'var(--plan-paper)';
export const LINE = 'var(--plan-line)';

/** Fill that draws a floor material as drafting symbols (planks, tiles, turf) instead of a colour. */
export const floorFill = (floor: FloorKind) =>
  floor === 'carpet' ? 'none' : `url(#bp-floor-${floor})`;

/** Fill that draws a cut wall's material as a section hatch. Plain paint and plaster share the single 45 degree hatch. */
export const wallFill = (style: WallStyle) => `url(#${WALL_HATCH[style]})`;
const WALL_HATCH: Record<WallStyle, string> = {
  plaster: 'bp-wall',
  paint: 'bp-wall',
  brick: 'bp-wall-brick',
  redbrick: 'bp-wall-brick',
  whitebrick: 'bp-wall-brick',
  concrete: 'bp-wall-concrete',
  woodv: 'bp-wall-wood',
  woodh: 'bp-wall-wood',
  batten: 'bp-wall-stripes',
  stripes: 'bp-wall-stripes',
  stone: 'bp-wall-stone',
  metro: 'bp-wall-tile',
  glass: 'bp-wall-glass',
  fence_picket: 'bp-wall-wood',
  fence_wire: 'bp-wall-glass',
  fence_panel: 'bp-wall-wood',
  wall_stone: 'bp-wall-stone',
  wall_brick_low: 'bp-wall-brick',
  hedge: 'bp-wall-stripes',
  fence_slat: 'bp-wall-wood',
  fence_bar: 'bp-wall-stripes',
  fence_iron: 'bp-wall-stripes',
  fence_glass: 'bp-wall-glass',
  wall_block: 'bp-wall-concrete',
  fence_rail: 'bp-wall-wood',
  fence_electric: 'bp-wall-glass',
  fence_bamboo: 'bp-wall-stripes',
};
