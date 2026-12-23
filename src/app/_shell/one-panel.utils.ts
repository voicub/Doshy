// One panel per edge: opening a panel closes the others that want the same room, and Esc closes the one opened last. Pure: the dashboard passes the set of open panels each render.

/** Every slide-over, sheet, card or full-screen layer the dashboard can open (the modal dialogs, palette and help own their Esc). */
export type PanelKey =
  | 'tools'
  | 'scene'
  | 'house'
  | 'plans'
  | 'stats'
  | 'energy'
  | 'inbox'
  | 'media'
  | 'calendar'
  | 'roomSheet'
  | 'layers'
  | 'rack'
  | 'left'
  | 'catalog'
  | 'device'
  | 'camera'
  | 'curtain'
  | 'history'
  | 'sky'
  | 'map'
  | 'mobile';

/** Where a panel sits. `sheet`: the compact bottom sheets and the popovers above and below the bars (Tools, Scene). `card`: the centred device cards. `bottom`: the history time bar. `full`: a layer over the whole screen. The house card is a right panel on a regular screen. */
export type Edge = 'left' | 'right' | 'sheet' | 'card' | 'bottom' | 'full';

export const EDGE: Record<PanelKey, Edge> = {
  left: 'left',
  catalog: 'left',
  plans: 'left',
  stats: 'right',
  energy: 'right',
  inbox: 'right',
  media: 'right',
  calendar: 'right',
  roomSheet: 'right',
  layers: 'right',
  rack: 'right',
  tools: 'sheet',
  scene: 'sheet',
  house: 'right',
  device: 'card',
  camera: 'card',
  curtain: 'card',
  history: 'bottom',
  sky: 'full',
  map: 'full',
  mobile: 'full',
};

/** The panel that was opened since the previous render, or null when nothing new opened. When several opened at once the last one in `open` wins. */
export function newestOpen(
  prev: ReadonlySet<PanelKey>,
  open: ReadonlySet<PanelKey>,
): PanelKey | null {
  let found: PanelKey | null = null;
  for (const k of open) if (!prev.has(k)) found = k;
  return found;
}

/** The room a panel competes for. Compact screens fit one thing: every panel shares one room, except the time bar and the full-screen layers, which sit apart. A regular screen has one room per edge. */
const roomOf = (k: PanelKey, compact: boolean): string =>
  compact && EDGE[k] !== 'bottom' && EDGE[k] !== 'full' ? 'all' : EDGE[k];

/** The open panels to close so `keep` has its room to itself: everything on a compact screen, the panels on the same edge on a regular one. */
export const othersOf = (open: ReadonlySet<PanelKey>, keep: PanelKey, compact = true): PanelKey[] =>
  [...open].filter((k) => k !== keep && roomOf(k, compact) === roomOf(keep, compact));

/** The panel Esc closes: the one opened last that is still open. `order` lists every panel in the order it opened (oldest first). */
export const escapeTarget = (
  order: readonly PanelKey[],
  open: ReadonlySet<PanelKey>,
): PanelKey | null => order.findLast((k) => open.has(k)) ?? null;

/** `order` brought up to date: what closed leaves, what opened since is added at the end (several at once keep the order of `open`). */
export const nextOrder = (order: readonly PanelKey[], open: ReadonlySet<PanelKey>): PanelKey[] => [
  ...order.filter((k) => open.has(k)),
  ...[...open].filter((k) => !order.includes(k)),
];

/** What one Esc press does. `used`: a menu or field already handled the key. `modal`: a dialog, the palette or the help owns the keyboard. */
export type EscapeInput = {
  order: readonly PanelKey[];
  open: ReadonlySet<PanelKey>;
  used: boolean;
  modal: boolean;
  cinema: boolean;
  typing: boolean;
  /** The Live view has a room in focus (Esc steps back from it when no panel is open). */
  roomFocused: boolean;
};
export type EscapeAction = { do: 'none' } | { do: 'room' } | { do: 'close'; panel: PanelKey };

/** Esc closes the panel opened last, also from a field inside it (a field that uses Esc itself marks the key as used); with no panel open it leaves the focused room (not while typing); a modal, cinema mode or a key somebody used is left alone. */
export function escapeAction(i: EscapeInput): EscapeAction {
  if (i.used || i.modal || i.cinema) return { do: 'none' };
  const panel = escapeTarget(i.order, i.open);
  if (panel) return { do: 'close', panel };
  return i.roomFocused && !i.typing ? { do: 'room' } : { do: 'none' };
}

export type OpenState = {
  tools: boolean;
  scene: boolean;
  house: boolean;
  plans: boolean;
  live: boolean;
  stats: boolean;
  energy: boolean;
  inbox: boolean;
  media: boolean;
  cal: boolean;
  roomSheet: boolean;
  layers: boolean;
  /** The Rack panel (src/features/racks): a right-hand panel in the Live view. */
  rack?: boolean;
  left: boolean;
  catalog: boolean;
  device: boolean;
  camera: boolean;
  curtain: boolean;
  history: boolean;
  sky: boolean;
  map: boolean;
  mobile: boolean;
};

/** Which panels are open now. */
export function openPanels(o: OpenState): Set<PanelKey> {
  const open = new Set<PanelKey>();
  if (o.tools) open.add('tools');
  if (o.scene) open.add('scene');
  if (o.house && o.live) open.add('house');
  if (o.plans) open.add('plans');
  if (o.stats) open.add('stats');
  if (o.energy) open.add('energy');
  if (o.inbox) open.add('inbox');
  if (o.media) open.add('media');
  if (o.cal) open.add('calendar');
  if (o.roomSheet) open.add('roomSheet');
  if (o.layers && o.live) open.add('layers');
  if (o.rack && o.live) open.add('rack');
  if (o.left) open.add('left');
  if (o.catalog) open.add('catalog');
  if (o.device) open.add('device');
  if (o.camera) open.add('camera');
  if (o.curtain) open.add('curtain');
  if (o.history && o.live) open.add('history');
  if (o.sky) open.add('sky');
  if (o.map) open.add('map');
  if (o.mobile) open.add('mobile');
  return open;
}
