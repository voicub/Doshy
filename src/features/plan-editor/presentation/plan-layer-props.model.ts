import type { Frame } from '@/features/plans/domain/plan-view.utils';
import type { Tool } from '@/features/plans/domain/plan-view-state.model';
import type { Level, Plan, Sel, Wall } from '@/features/plans/domain/plan.model';
import type { Box } from '@/core/lib/view-inset.utils';
import type { Gesture } from '@/features/plan-editor/application/use-gesture';
import type { PlanPointer } from '@/features/plan-editor/application/use-plan-pointer';

export type PlanLayersProps = {
  /** Every level, and the active level's own plan. */
  full: Plan;
  plan: Plan;
  activeLevel: string;
  lower: Level | undefined;
  sel: Sel;
  tool: Tool;
  hatchOf: Record<string, Wall['style']>;
  /** The visible rectangle of the plan (metres), screen-constant unit, metres per pixel, and px for dimension tags. */
  vb: Frame;
  u: number;
  px: number;
  dpx: number;
  /** Handle size multiplier (1.7 on touchscreens), compact screens, dimensions shown. */
  touch: number;
  tiny: boolean;
  showDims: boolean;
  /** How far from a wall a tap still lands on it (metres), and the area the bars leave free. */
  reach: number;
  free: Box;
  g: Gesture;
  pointer: PlanPointer;
};
