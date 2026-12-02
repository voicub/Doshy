import type { GlassTint, OpeningStyle, SelType } from './plan.model';

export type Tool =
  | 'select'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'pillar'
  | 'paint'
  | 'stairwell'
  | 'garden'
  | 'lines'
  | 'pipes'
  | 'circuits'
  | 'wifi'
  | 'ruler'
  | 'annotate'
  | `add:${string}`;

/** live: the 3D scene. plan: walls, rooms, doors, windows. furniture: placing and shaping furniture. ha: linking things to Home Assistant. */
export type View = 'live' | 'plan' | 'furniture' | 'ha';
export const VIEWS: readonly View[] = ['live', 'plan', 'furniture', 'ha'];

/** Which levels the 3D scene and the 2D editor show: every one, the active one and all below it, or just the active one. */
export type LevelView = 'all' | 'upTo' | 'only';
export const LEVEL_VIEWS: readonly LevelView[] = ['all', 'upTo', 'only'];

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type Environment = 'studio' | 'garden';

/** What the next door / window placed looks like: size plus optional style, frame colour and glass tint (all copied onto the new opening). */
export type OpeningSize = {
  width: number;
  height: number;
  sill: number;
  style?: OpeningStyle;
  color?: string;
  tint?: GlassTint;
};

/** What can be selected in each view (live selects nothing). Plan: items only when they are pillars (see `viewPicksItem`). */
export const SEL_VIEWS: Record<View, readonly SelType[]> = {
  live: [],
  plan: ['wall', 'room', 'opening', 'void', 'item', 'ground', 'path'],
  furniture: ['item'],
  ha: ['item', 'room', 'opening'],
};

const PLAN_TOOLS: readonly Tool[] = [
  'wall',
  'room',
  'door',
  'window',
  'pillar',
  'paint',
  'stairwell',
  'garden',
  'lines',
  'pipes',
  'circuits',
  'wifi',
  'ruler',
  'annotate',
];

/** Does this view honour this tool? Select works everywhere; the plan view has the drawing tools; furniture places pieces and paints. */
export const viewAllowsTool = (view: View, tool: Tool): boolean =>
  tool === 'select' ||
  (view === 'plan'
    ? PLAN_TOOLS.includes(tool)
    : view === 'furniture'
      ? tool.startsWith('add:') || tool === 'paint'
      : false);
