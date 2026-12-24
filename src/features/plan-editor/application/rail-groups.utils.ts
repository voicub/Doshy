// The tool rail's groups: which tools of the registry each editing mode shows as one button, and what the Plan menu holds. Pure.
// The tools themselves (label, icon, hint, how they run) stay in the registry (`plan-tool.registry.ts`, `furniture-tool.registry.ts`, ...): a group only names them by id,
// so a tool is described once and the rail, the Tools sheet and the palette cannot drift apart.
import { PLAN_TOOLS } from '@/features/plan-editor/application/plan-tools.constants';

/** The modes with an editing rail (the persisted value of Link is still `ha`). */
export type RailMode = 'plan' | 'furniture' | 'ha';

/** What decides which tool of a group is lit: the drawing tool, "pick through", the catalog and the entity browser being open, the energy tool. */
export type RailState = {
  tool: string;
  passThrough: boolean;
  catalog: boolean;
  browser: boolean;
  flow: boolean;
  /** "Select several" is on: a tap adds or removes a piece. */
  several?: boolean;
};

/** One tool of a group: its registry id, and when it counts as on (an action such as Duplicate is never on). */
export type RailItem = { id: string; on?: (s: RailState) => boolean };

/** One button of the rail. A group of one tool is a plain toggle; a group of several opens a flyout and its button shows the tool used last. */
export type RailGroup = {
  id: string;
  label: string;
  items: readonly RailItem[];
  /** Shown only while its tool has something to act on (Parts: only when the plan has pieces with parts built in). */
  optional?: boolean;
};

const draw = (tool: string): RailItem => ({ id: `draw-${tool}`, on: (s) => s.tool === tool });
const only = (id: string, label: string, item: RailItem): RailGroup => ({
  id,
  label,
  items: [item],
});

/** Plan mode: 15 drawing tools in 5 groups. */
const PLAN_GROUPS: readonly RailGroup[] = [
  only('select', 'Select', draw('select')),
  {
    id: 'build',
    label: 'Build',
    items: ['wall', 'room', 'door', 'window', 'pillar', 'stairwell'].map(draw),
  },
  { id: 'surfaces', label: 'Surfaces', items: ['paint', 'garden', 'lines'].map(draw) },
  { id: 'measure', label: 'Measure', items: ['ruler', 'annotate'].map(draw) },
  { id: 'systems', label: 'Systems', items: ['pipes', 'circuits', 'wifi'].map(draw) },
];

const FURNITURE_GROUPS: readonly RailGroup[] = [
  {
    id: 'select',
    label: 'Select',
    items: [
      { id: 'furniture-select', on: (s) => s.tool === 'select' && !s.catalog },
      { id: 'pick-through', on: (s) => s.passThrough },
      { id: 'select-several', on: (s) => !!s.several },
    ],
  },
  only('catalog', 'Catalog', { id: 'catalog', on: (s) => s.catalog || s.tool.startsWith('add:') }),
  only('paint', 'Paint', { id: 'furniture-paint', on: (s) => s.tool === 'paint' }),
  {
    id: 'edit',
    label: 'Edit',
    items: [{ id: 'duplicate' }, { id: 'rotate' }, { id: 'lock' }, { id: 'delete' }],
  },
  { ...only('parts', 'Parts', { id: 'separate-parts' }), optional: true },
];

const LINK_GROUPS: readonly RailGroup[] = [
  only('entities', 'Entities', { id: 'entities', on: (s) => s.browser }),
  only('areas', 'Areas', { id: 'areas' }),
  only('sync', 'Sync', { id: 'twin-sync' }),
  only('energy', 'Energy', { id: 'connect-energy', on: (s) => s.flow }),
];

export const RAIL_GROUPS: Record<RailMode, readonly RailGroup[]> = {
  plan: PLAN_GROUPS,
  furniture: FURNITURE_GROUPS,
  ha: LINK_GROUPS,
};

/** The Plan menu (a kebab at the end of the rail), in two sections: panels, then file actions. Registry ids, in the order of the menu. */
export const PLAN_MENU: readonly (readonly string[])[] = [
  ['building', 'site', 'daylight', 'trace', 'twin-sync'],
  ['templates', 'export-plan', 'import-plan', 'reset-plan'],
];

/** The mode a view name has a rail for, or null (Live has none). */
export const railMode = (view: string): RailMode | null =>
  view === 'plan' || view === 'furniture' || view === 'ha' ? view : null;

/** The item of a group that is on right now, if any. */
export const activeItem = (g: RailGroup, s: RailState): RailItem | undefined =>
  g.items.find((i) => i.on?.(s));

/** The item a group's button stands for: the one that is on, else the one used last, else the first. */
export function shownItem(
  g: RailGroup,
  s: RailState,
  last: Readonly<Record<string, string | undefined>>,
): RailItem {
  return activeItem(g, s) ?? g.items.find((i) => i.id === last[g.id]) ?? g.items[0];
}

/** The drawing tools of Plan mode that no rail group names (none today: the rail test fails if a tool is added without a group). */
export const unplacedPlanTools = (): string[] => {
  const placed = new Set(RAIL_GROUPS.plan.flatMap((g) => g.items.map((i) => i.id)));
  return PLAN_TOOLS.map((t) => `draw-${t.tool}`).filter((id) => !placed.has(id));
};
