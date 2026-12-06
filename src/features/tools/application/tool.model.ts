import type { ComponentType } from 'react';
import type { View } from '@/features/plans/domain/plan-view-state.model';

/** The Tools sheet's sections, in order. `edit` lists the editing tools of Plan, Furniture and Link on the regular layout (the compact layouts keep them in the edit strip). */
export type ToolGroup = 'edit' | 'home' | 'control' | 'insight' | 'explore' | 'manage';
export const TOOL_GROUPS: readonly ToolGroup[] = [
  'edit',
  'home',
  'control',
  'insight',
  'explore',
  'manage',
];
export const GROUP_LABEL: Record<ToolGroup, string> = {
  edit: 'Edit',
  home: 'Home',
  control: 'Control',
  insight: 'Insight',
  explore: 'Explore',
  manage: 'Manage',
};

/**
 * Panels whose open state the dashboard owns (they are React state there, not a store a feature can reach): a tool names one and the shell opens it.
 * `select` closes the catalog and picks the Select tool (Furniture mode). `scene` is the Scene and sky view of the Tools sheet itself, `palette` the command palette, `help` the shortcuts overlay.
 */
export type ShellPanel =
  | 'browser'
  | 'areas'
  | 'climate'
  | 'plex'
  | 'stats'
  | 'scenes'
  | 'plans'
  | 'data'
  | 'graphics'
  | 'building'
  | 'site'
  | 'daylight'
  | 'trace'
  | 'newplan'
  | 'catalog'
  | 'select'
  | 'scene'
  | 'palette'
  | 'help';

/** `toggle`: the bar, a tile or a hotkey (a second press closes the panel). `open`: the command palette (it only ever opens). */
export type ToolHow = 'toggle' | 'open';

/** Something the tool needs before it is worth showing: a TV linked to a TV entity, or one of the two layouts. */
export type ToolNeed = 'tv' | 'compact' | 'regular';

export type ToolIcon = ComponentType<{ size?: number; weight?: 'regular' | 'fill' | 'bold' }>;

/**
 * One thing the Tools sheet, the mode bar's pins and the command palette can open. A feature registers its own in a `<name>-tool.registry.ts` file
 * (`registerTool`, at module scope) that src/app/_shell/tools.registry.ts imports once. Give a tool either a `panel` (the shell opens it) or a `run`.
 */
export type ToolDef = {
  /** kebab-case, never renamed once shipped (a pin saves it). The palette row is `act:<id>`. */
  id: string;
  label: string;
  /** One short sentence: the tile's tooltip, the palette note and a search term. */
  hint: string;
  icon: ToolIcon;
  group: ToolGroup;
  /** The modes the tool shows in (a pin hides in the others); every mode when omitted. Running it in another mode switches to its first mode, then opens it. */
  modes?: readonly View[];
  /** Hidden in kiosk mode when false (the developer rows). Shown when omitted. */
  kiosk?: boolean;
  /** The key that toggles it, shown on the tile and in the palette (the keys themselves live in use-hotkeys.ts). */
  hotkey?: string;
  /** Extra words the search finds (the old names of the tool, what it is for). */
  keywords?: string;
  needs?: ToolNeed;
  /** False: no palette row (another provider already has the rows for it, or it is a mode-local control). */
  palette?: boolean;
  /** False: no tile in the Tools sheet and no pin, the command palette row only (the tool's real door is somewhere else: History and Events live in the Layers sheet). */
  tile?: boolean;
  panel?: ShellPanel;
  run?: (how: ToolHow) => void;
  /** Hooks: whether the tool's panel is open, whether it has nothing to act on (no piece selected), and a count to show on its tile. Called by its tile, so they may read stores. */
  useActive?: () => boolean;
  useDisabled?: () => boolean;
  useBadge?: () => number;
};

/** What decides whether a tool shows right now. */
export type ToolEnv = { view: View; compact: boolean; kiosk: boolean; hasTv: boolean };

/** The shell's side of opening a tool: the panels the dashboard owns. */
export type ToolShell = {
  isOpen: (panel: ShellPanel) => boolean;
  open: (panel: ShellPanel) => void;
  toggle: (panel: ShellPanel) => void;
};
