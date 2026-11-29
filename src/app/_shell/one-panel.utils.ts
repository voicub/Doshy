// On a small screen only one panel fits: opening another one closes the rest. Pure: the dashboard passes the set of open panels each render.

/** Every slide-over, sheet or card the dashboard can open. */
export type PanelKey =
  | 'menu'
  | 'house'
  | 'plans'
  | 'stats'
  | 'energy'
  | 'inbox'
  | 'media'
  | 'calendar'
  | 'roomSheet'
  | 'left'
  | 'catalog'
  | 'device'
  | 'camera'
  | 'curtain';

/** The panel that was opened since the previous render, or null when nothing new opened. When several opened at once the last one in `open` wins. */
export function newestOpen(
  prev: ReadonlySet<PanelKey>,
  open: ReadonlySet<PanelKey>,
): PanelKey | null {
  let found: PanelKey | null = null;
  for (const k of open) if (!prev.has(k)) found = k;
  return found;
}

/** Everything open except `keep`: the panels to close so `keep` has the room to itself. */
export const othersOf = (open: ReadonlySet<PanelKey>, keep: PanelKey): PanelKey[] =>
  [...open].filter((k) => k !== keep);

export type OpenState = {
  menu: boolean;
  house: boolean;
  plans: boolean;
  live: boolean;
  stats: boolean;
  energy: boolean;
  inbox: boolean;
  media: boolean;
  cal: boolean;
  roomSheet: boolean;
  left: boolean;
  catalog: boolean;
  device: boolean;
  camera: boolean;
  curtain: boolean;
};

/** Which panels are open now. */
export function openPanels(o: OpenState): Set<PanelKey> {
  const open = new Set<PanelKey>();
  if (o.menu) open.add('menu');
  if (o.house && o.live) open.add('house');
  if (o.plans) open.add('plans');
  if (o.stats) open.add('stats');
  if (o.energy) open.add('energy');
  if (o.inbox) open.add('inbox');
  if (o.media) open.add('media');
  if (o.cal) open.add('calendar');
  if (o.roomSheet) open.add('roomSheet');
  if (o.left) open.add('left');
  if (o.catalog) open.add('catalog');
  if (o.device) open.add('device');
  if (o.camera) open.add('camera');
  if (o.curtain) open.add('curtain');
  return open;
}
