import type { View } from '@/features/plans/domain/plan-view-state.model';

/**
 * Every control the old desktop dock and the old compact menu offered, read from the code before the mode bar replaced them
 * (the old dock-actions, dock-parts and compact-menu files of src/app/_shell and its scene-controls.tsx, as of commit d8fe64c).
 * `label` is the old accessible name. `modes` are the modes the control showed in. `from` says where it lived.
 * `conditional`: shown only when the plan has a TV linked to a TV entity.
 * The mode switch itself (Live, Plan, Furniture, Link) and the palette button are listed once under `MODES` and `PALETTE`.
 */
export type OldControl = {
  label: string;
  modes: readonly View[];
  from: 'dock' | 'compact-menu';
  conditional?: 'tv';
};

const ALL: readonly View[] = ['live', 'plan', 'furniture', 'ha'];

export const MODES = ['Live', 'Plan', 'Furniture', 'Link'] as const;
export const PALETTE = 'Search and commands';

/** The feature panels of the Live dock (LiveActions). */
const LIVE_PANELS: OldControl[] = [
  { label: 'Entities', modes: ['live', 'ha'], from: 'dock' },
  { label: 'Climate', modes: ['live'], from: 'dock' },
  { label: 'Plex / Bedroom TV', modes: ['live'], from: 'dock', conditional: 'tv' },
  { label: 'Statistics', modes: ['live'], from: 'dock' },
  { label: 'Scenes', modes: ['live'], from: 'dock' },
  { label: 'Routines', modes: ['live'], from: 'dock' },
  { label: 'Home health', modes: ['live'], from: 'dock' },
  { label: 'Twin health', modes: ['live'], from: 'dock' },
  { label: 'Advisor', modes: ['live'], from: 'dock' },
  { label: 'Media', modes: ['live'], from: 'dock' },
  { label: 'Energy', modes: ['live'], from: 'dock' },
  { label: 'History', modes: ['live'], from: 'dock' },
  { label: 'Sunlight in this room', modes: ['live', 'plan'], from: 'dock' },
  { label: 'Night sky', modes: ['live'], from: 'dock' },
  { label: 'Map of zones and people', modes: ['live', 'ha'], from: 'dock' },
  { label: 'Walk through the home', modes: ['live'], from: 'dock' },
];

/** Plan mode (PlanActions): the 15 drawing tools, undo and redo, the plan panels and the file actions. */
const PLAN: OldControl[] = [
  ...[
    'Select',
    'Wall',
    'Room',
    'Door',
    'Window',
    'Pillar',
    'Paint',
    'Stairs opening',
    'Garden',
    'Garden lines',
    'Measure',
    'Notes',
    'Pipes',
    'Circuits',
    'Wi-Fi survey',
  ].map((label): OldControl => ({ label, modes: ['plan'], from: 'dock' })),
  { label: 'Undo', modes: ['plan', 'furniture'], from: 'dock' },
  { label: 'Redo', modes: ['plan', 'furniture'], from: 'dock' },
  { label: 'Building and levels', modes: ['plan'], from: 'dock' },
  { label: 'Surroundings', modes: ['plan'], from: 'dock' },
  { label: 'Floor plan image to trace over', modes: ['plan'], from: 'dock' },
  {
    label: 'Sync floors, rooms and devices from Home Assistant',
    modes: ['plan', 'ha'],
    from: 'dock',
  },
  { label: 'Start from a template', modes: ['plan'], from: 'dock' },
  { label: 'Export plan', modes: ['plan'], from: 'dock' },
  { label: 'Import plan', modes: ['plan'], from: 'dock' },
  { label: 'Reset to starter', modes: ['plan'], from: 'dock' },
];

/** Furniture mode (FurnitureActions). */
const FURNITURE: OldControl[] = [
  { label: 'Select and move', modes: ['furniture'], from: 'dock' },
  { label: 'Catalog', modes: ['furniture'], from: 'dock' },
  { label: 'Paint', modes: ['furniture'], from: 'dock' },
  { label: 'Duplicate', modes: ['furniture'], from: 'dock' },
  { label: 'Rotate 90 degrees', modes: ['furniture'], from: 'dock' },
  { label: 'Lock in place', modes: ['furniture'], from: 'dock' },
  { label: 'Delete', modes: ['furniture'], from: 'dock' },
  { label: 'Pick through: a click selects what is behind', modes: ['furniture'], from: 'dock' },
];

/** Link mode (HaActions). Entities, Sync and Map are listed above, in their other modes. */
const LINK: OldControl[] = [
  { label: 'Map areas to rooms', modes: ['ha'], from: 'dock' },
  { label: 'Connect energy', modes: ['ha'], from: 'dock' },
];

/** The settings end of the dock (SettingsActions), in every mode. */
const SETTINGS: OldControl[] = [
  { label: 'Your plans', modes: ALL, from: 'dock' },
  { label: 'Mobile dashboards: card dashboards for phones', modes: ALL, from: 'dock' },
  { label: 'Maintenance', modes: ALL, from: 'dock' },
  { label: 'Data and backups', modes: ALL, from: 'dock' },
  { label: 'Share a picture, a video or a read-only link', modes: ALL, from: 'dock' },
  { label: 'Graphics quality', modes: ALL, from: 'dock' },
];

/** Rows only the compact menu had (CompactMenu, PanelRows, SceneControls, SkyControls, DisplaySettings). */
const COMPACT_ONLY: OldControl[] = [
  { label: 'Calendar', modes: ALL, from: 'compact-menu' },
  { label: 'Notifications', modes: ALL, from: 'compact-menu' },
  { label: 'Display', modes: ALL, from: 'compact-menu' },
  { label: 'Keyboard shortcuts', modes: ALL, from: 'compact-menu' },
  { label: 'Events', modes: ['live'], from: 'compact-menu' },
  { label: 'Scene and sky', modes: ['live'], from: 'compact-menu' },
];

export const OLD_CONTROLS: readonly OldControl[] = [
  ...LIVE_PANELS,
  ...PLAN,
  ...FURNITURE,
  ...LINK,
  ...SETTINGS,
  ...COMPACT_ONLY,
];

/** The dock's button counts the audit measured (desktop, 1366x768, TV not linked is one less in Live). */
export const OLD_DOCK_COUNT: Record<View, number> = { live: 27, plan: 37, furniture: 21, ha: 16 };
