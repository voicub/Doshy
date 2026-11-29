import type { MobileCard, MobileCardKind } from './mobile-dashboard.model';
import { CLOCK_ZONE_CHOICES } from './mobile-clock.utils';

/**
 * The card kinds a mobile dashboard can hold (docs/mobile.md). One table feeds the viewer (what to draw), the configurator (what to ask) and the server's
 * sanitiser (what to keep), so a new kind or option is one entry here. Pure: no React, no Home Assistant.
 */

export type CardSize = 1 | 2 | 3 | 4;

/** What the configurator asks for: entities (picker filtered by `domains`), rooms, `links` (shortcut targets, see `parseShortcut`), `dashboard` (an Embed card's own picker), or nothing. */
export type CardNeeds = 'entities' | 'room' | 'links' | 'dashboard' | 'none';

/** `hidden`: set by the kind's own editor (the embed picker), not listed as a plain field. */
export type CardOption = { hidden?: true } & (
  | { key: string; label: string; type: 'toggle'; default: boolean }
  | {
      key: string;
      label: string;
      type: 'select';
      choices: readonly { value: string; label: string }[];
      default: string;
    }
  | { key: string; label: string; type: 'number'; min: number; max: number; default: number }
  | { key: string; label: string; type: 'text'; max: number; default: string }
);

export type CardSpec = {
  kind: MobileCardKind;
  /** plain words for the type picker */
  label: string;
  hint: string;
  /** a Phosphor icon in kebab-case (`lightbulb` = LightbulbIcon): the UI maps it, this module stays free of React */
  icon: string;
  defaultTitle: string;
  defaultSize: CardSize;
  sizes: CardSize[];
  needs: CardNeeds;
  /** entity domains the picker offers; absent = any entity */
  domains?: string[];
  /** with nothing picked, what the card shows instead ("all your lights"); null = nothing picked is an empty card */
  emptyMeans: string | null;
  /** the most entities one card holds; absent = MAX_ENTITIES */
  maxEntities?: number;
  options: CardOption[];
};

const S124: CardSize[] = [1, 2, 4];
const S1234: CardSize[] = [1, 2, 3, 4];

const layout: CardOption = {
  key: 'layout',
  label: 'Show as',
  type: 'select',
  choices: [
    { value: 'tiles', label: 'Tiles' },
    { value: 'list', label: 'List' },
  ],
  default: 'tiles',
};
/** A "Style" choice; the first choice is the default and is what a card without the option shows. */
const variant = (...choices: [string, string][]): CardOption => ({
  key: 'variant',
  label: 'Style',
  type: 'select',
  choices: choices.map(([value, label]) => ({ value, label })),
  default: choices[0][0],
});
const SENSE = ['sensor', 'input_number', 'number'];

export const MOBILE_CARDS: Record<MobileCardKind, CardSpec> = {
  rooms: {
    kind: 'rooms',
    label: 'Rooms',
    hint: 'One tile per room with its temperature and how many lights are on.',
    icon: 'squares-four',
    defaultTitle: 'Rooms',
    defaultSize: 2,
    sizes: S124,
    needs: 'room',
    emptyMeans: 'all your rooms',
    options: [
      { key: 'allLights', label: "Show an 'all lights' switch", type: 'toggle', default: true },
      variant(['tiles', 'Tiles'], ['strip', 'Slim strip'], ['orbs', 'Glowing orbs']),
    ],
  },
  lights: {
    kind: 'lights',
    label: 'Lights',
    hint: 'Switch lights on and off and dim them.',
    icon: 'lightbulb',
    defaultTitle: 'Lights',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    domains: ['light'],
    emptyMeans: 'all your lights',
    options: [
      { key: 'slider', label: 'Brightness slider', type: 'toggle', default: true },
      layout,
      variant(['tiles', 'Tiles'], ['orbs', 'Glowing orbs']),
    ],
  },
  climate: {
    kind: 'climate',
    label: 'Climate',
    hint: 'See the temperature and change the target.',
    icon: 'thermometer',
    defaultTitle: 'Climate',
    defaultSize: 2,
    sizes: S124,
    needs: 'entities',
    domains: ['climate'],
    emptyMeans: 'all your thermostats',
    options: [variant(['dial', 'Dial'], ['compact', 'Compact'], ['ring', 'Big ring'])],
  },
  covers: {
    kind: 'covers',
    label: 'Blinds and doors',
    hint: 'Open, close or stop blinds, curtains and garage doors.',
    icon: 'blinds',
    defaultTitle: 'Blinds',
    defaultSize: 2,
    sizes: S124,
    needs: 'entities',
    domains: ['cover'],
    emptyMeans: 'everything that opens and closes',
    options: [variant(['sliders', 'Sliders'], ['buttons', 'Buttons'])],
  },
  scenes: {
    kind: 'scenes',
    label: 'Scenes',
    hint: 'One tap to run a scene, including the ones you made in Doshy.',
    icon: 'sparkle',
    defaultTitle: 'Scenes',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    domains: ['scene', 'script'],
    emptyMeans: 'all your scenes',
    options: [
      { key: 'doshyScenes', label: 'Include scenes made in Doshy', type: 'toggle', default: true },
      variant(['tiles', 'Tiles'], ['posters', 'Posters'], ['carousel', 'Swipe through']),
    ],
  },
  people: {
    kind: 'people',
    label: 'People',
    hint: 'Who is home and who is away.',
    icon: 'users',
    defaultTitle: 'People',
    defaultSize: 2,
    sizes: S124,
    needs: 'entities',
    domains: ['person'],
    emptyMeans: 'everyone',
    options: [variant(['avatars', 'Faces'], ['list', 'List'])],
  },
  cameras: {
    kind: 'cameras',
    label: 'Cameras',
    hint: 'A live picture from each camera.',
    icon: 'camera',
    defaultTitle: 'Cameras',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    domains: ['camera'],
    emptyMeans: 'all your cameras',
    options: [
      {
        key: 'refresh',
        label: 'Refresh every (seconds)',
        type: 'number',
        min: 10,
        max: 300,
        default: 30,
      },
      variant(['grid', 'Grid'], ['carousel', 'Swipe through']),
    ],
  },
  media: {
    kind: 'media',
    label: 'Media',
    hint: 'What is playing, with play, pause and volume.',
    icon: 'music-notes',
    defaultTitle: 'Media',
    defaultSize: 2,
    sizes: S124,
    needs: 'entities',
    domains: ['media_player'],
    emptyMeans: 'all your players',
    options: [
      { key: 'volume', label: 'Volume slider', type: 'toggle', default: true },
      variant(['full', 'Full'], ['compact', 'Compact'], ['now', 'Now playing']),
    ],
  },
  sensors: {
    kind: 'sensors',
    label: 'Sensors',
    hint: 'Readings such as temperature, humidity or a door that is open.',
    icon: 'gauge',
    defaultTitle: 'Sensors',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    domains: ['sensor', 'binary_sensor'],
    emptyMeans: null,
    options: [
      { key: 'trend', label: 'Small trend line', type: 'toggle', default: true },
      variant(['tiles', 'Tiles'], ['rings', 'Rings'], ['list', 'List'], ['wall', 'Number wall']),
    ],
  },
  energy: {
    kind: 'energy',
    label: 'Energy',
    hint: 'How much power the house uses now and today.',
    icon: 'lightning',
    defaultTitle: 'Energy',
    defaultSize: 2,
    sizes: S124,
    needs: 'none',
    emptyMeans: null,
    options: [{ key: 'today', label: "Show today's total", type: 'toggle', default: true }],
  },
  weather: {
    kind: 'weather',
    label: 'Weather',
    hint: "Today's weather from Home Assistant.",
    icon: 'cloud-sun',
    defaultTitle: 'Weather',
    defaultSize: 2,
    sizes: S124,
    needs: 'entities',
    domains: ['weather'],
    emptyMeans: 'the first weather source',
    options: [
      {
        key: 'forecast',
        label: 'Forecast',
        type: 'select',
        choices: [
          { value: 'none', label: 'None' },
          { value: 'daily', label: 'Daily' },
          { value: 'hourly', label: 'Hourly' },
          { value: 'both', label: 'Daily and hourly' },
        ],
        default: 'daily',
      },
      { key: 'days', label: 'Days to show', type: 'number', min: 3, max: 7, default: 5 },
      { key: 'detail', label: 'Wind, humidity, pressure and UV', type: 'toggle', default: true },
      variant(['full', 'Full'], ['compact', 'Compact'], ['orb', 'Orb'], ['week', '7 day graph']),
    ],
  },
  entities: {
    kind: 'entities',
    label: 'Anything',
    hint: 'Pick any devices; each tile does the right thing for what it is.',
    icon: 'toggle-left',
    defaultTitle: 'Devices',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    emptyMeans: null,
    options: [layout],
  },
  table: {
    kind: 'table',
    label: 'Table',
    hint: 'Devices as a sortable table: name, state, room and when it last changed.',
    icon: 'table',
    defaultTitle: 'Table',
    defaultSize: 4,
    sizes: S124,
    needs: 'entities',
    emptyMeans: 'all your sensors',
    options: [
      { key: 'colState', label: 'State column', type: 'toggle', default: true },
      { key: 'colRoom', label: 'Room column', type: 'toggle', default: true },
      { key: 'colChanged', label: 'Last changed column', type: 'toggle', default: false },
      { key: 'valueOnly', label: 'Values only (no unit words)', type: 'toggle', default: false },
      {
        key: 'sort',
        label: 'Sort by',
        type: 'select',
        choices: [
          { value: 'name', label: 'Name' },
          { value: 'state', label: 'State' },
          { value: 'room', label: 'Room' },
          { value: 'changed', label: 'Last changed' },
        ],
        default: 'name',
      },
      {
        key: 'density',
        label: 'Rows',
        type: 'select',
        choices: [
          { value: 'comfortable', label: 'Comfortable' },
          { value: 'compact', label: 'Compact' },
        ],
        default: 'comfortable',
      },
    ],
  },
  shortcuts: {
    kind: 'shortcuts',
    label: 'Shortcuts',
    hint: 'Buttons that open your 3D home, a room, the map or another mobile dashboard.',
    icon: 'arrow-square-out',
    defaultTitle: 'Go to',
    defaultSize: 2,
    sizes: S124,
    needs: 'links',
    emptyMeans: null,
    options: [],
  },
  note: {
    kind: 'note',
    label: 'Note',
    hint: 'A line or two of text, such as the Wi-Fi password or a reminder.',
    icon: 'note',
    defaultTitle: 'Note',
    defaultSize: 2,
    sizes: S1234,
    needs: 'none',
    emptyMeans: null,
    options: [
      { key: 'text', label: 'Text', type: 'text', max: 500, default: '' },
      {
        key: 'tone',
        label: 'Look',
        type: 'select',
        choices: [
          { value: 'plain', label: 'Plain' },
          { value: 'info', label: 'Highlighted' },
          { value: 'warning', label: 'Warning' },
        ],
        default: 'plain',
      },
    ],
  },
  graph: {
    kind: 'graph',
    label: 'Graph',
    hint: 'A chart of how sensors changed over the last hours or days.',
    icon: 'chart-line',
    defaultTitle: 'Graph',
    defaultSize: 4,
    sizes: S1234,
    needs: 'entities',
    domains: [...SENSE, 'binary_sensor', 'climate'],
    maxEntities: 6,
    emptyMeans: null,
    options: [
      {
        key: 'range',
        label: 'Show the last',
        type: 'select',
        choices: [
          { value: '1h', label: 'Hour' },
          { value: '6h', label: '6 hours' },
          { value: '24h', label: 'Day' },
          { value: '7d', label: 'Week' },
          { value: '30d', label: 'Month' },
        ],
        default: '24h',
      },
      {
        key: 'chart',
        label: 'Chart',
        type: 'select',
        choices: [
          { value: 'line', label: 'Line' },
          { value: 'area', label: 'Area' },
          { value: 'bars', label: 'Bars' },
          { value: 'steps', label: 'Steps' },
        ],
        default: 'line',
      },
      { key: 'smooth', label: 'Smooth curves', type: 'toggle', default: true },
      { key: 'stack', label: 'Stack the series', type: 'toggle', default: false },
      { key: 'glow', label: 'Soft glow', type: 'toggle', default: true },
    ],
  },
  gauge: {
    kind: 'gauge',
    label: 'Gauge',
    hint: 'One reading on a dial, with colours for low, fine and high.',
    icon: 'speedometer',
    defaultTitle: 'Gauge',
    defaultSize: 1,
    sizes: S1234,
    needs: 'entities',
    domains: SENSE,
    maxEntities: 1,
    emptyMeans: null,
    options: [
      { key: 'min', label: 'Lowest value', type: 'number', min: -100000, max: 100000, default: 0 },
      {
        key: 'max',
        label: 'Highest value',
        type: 'number',
        min: -100000,
        max: 100000,
        default: 100,
      },
      {
        key: 'style',
        label: 'Look',
        type: 'select',
        choices: [
          { value: 'arc', label: 'Arc' },
          { value: 'ring', label: 'Ring' },
          { value: 'bar', label: 'Bar' },
        ],
        default: 'arc',
      },
      {
        key: 'zones',
        label: 'Colours',
        type: 'select',
        choices: [
          { value: 'none', label: 'One colour' },
          { value: 'good-low', label: 'Low is good' },
          { value: 'good-high', label: 'High is good' },
          { value: 'good-middle', label: 'Middle is good' },
        ],
        default: 'none',
      },
      { key: 'lo', label: 'Low zone ends at (%)', type: 'number', min: 0, max: 100, default: 33 },
      {
        key: 'hi',
        label: 'High zone starts at (%)',
        type: 'number',
        min: 0,
        max: 100,
        default: 66,
      },
    ],
  },
  stat: {
    kind: 'stat',
    label: 'Big number',
    hint: 'One number, large, with the change since yesterday and a tiny trend.',
    icon: 'trend-up',
    defaultTitle: 'Stat',
    defaultSize: 1,
    sizes: S1234,
    needs: 'entities',
    domains: SENSE,
    maxEntities: 1,
    emptyMeans: null,
    options: [
      variant(['number', 'Number'], ['huge', 'Huge'], ['backdrop', 'Trend behind']),
      { key: 'delta', label: 'Change since yesterday', type: 'toggle', default: true },
      { key: 'spark', label: 'Small trend line', type: 'toggle', default: true },
    ],
  },
  energyflow: {
    kind: 'energyflow',
    label: 'Energy flow',
    hint: "Live power flow between solar, grid, battery, home and car, with today's totals.",
    icon: 'lightning',
    defaultTitle: 'Energy flow',
    defaultSize: 4,
    sizes: S1234,
    needs: 'none',
    emptyMeans: null,
    options: [
      {
        key: 'variant',
        label: 'Show as',
        type: 'select',
        choices: [
          { value: 'diagram', label: 'Flow diagram' },
          { value: 'bars', label: 'Bars' },
          { value: 'orbit', label: 'Orbit' },
        ],
        default: 'diagram',
      },
      { key: 'today', label: "Show today's totals", type: 'toggle', default: true },
    ],
  },
  presence: {
    kind: 'presence',
    label: 'Presence',
    hint: 'Who is home, where, a 24 h timeline and who arrived or left.',
    icon: 'users-three',
    defaultTitle: 'Presence',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    domains: ['person'],
    emptyMeans: 'everyone',
    options: [
      variant(['full', 'Full'], ['compact', 'Faces only']),
      { key: 'timeline', label: '24 hour timeline', type: 'toggle', default: true },
      { key: 'feed', label: 'Arrivals and departures', type: 'toggle', default: true },
      { key: 'byRoom', label: 'Group by room', type: 'toggle', default: true },
    ],
  },
  clock: {
    kind: 'clock',
    label: 'Clock',
    hint: 'A big clock and date, optionally a second time zone and your next event.',
    icon: 'clock',
    defaultTitle: 'Clock',
    defaultSize: 2,
    sizes: S1234,
    needs: 'none',
    emptyMeans: null,
    options: [
      variant(['big', 'Big'], ['compact', 'Compact']),
      { key: 'date', label: 'Show the date', type: 'toggle', default: true },
      { key: 'seconds', label: 'Show seconds', type: 'toggle', default: false },
      {
        key: 'hour12',
        label: 'Hours',
        type: 'select',
        choices: [
          { value: 'auto', label: 'Automatic' },
          { value: '12', label: '12 hour' },
          { value: '24', label: '24 hour' },
        ],
        default: 'auto',
      },
      {
        key: 'tz',
        label: 'Second time zone',
        type: 'select',
        choices: CLOCK_ZONE_CHOICES,
        default: '',
      },
      { key: 'event', label: 'Next calendar event', type: 'toggle', default: false },
    ],
  },
  quick: {
    kind: 'quick',
    label: 'Quick actions',
    hint: 'Big one-tap buttons for the lights, scenes and devices you use every day.',
    icon: 'rocket-launch',
    defaultTitle: 'Quick actions',
    defaultSize: 2,
    sizes: S1234,
    needs: 'entities',
    emptyMeans: null,
    options: [
      { key: 'labels', label: 'Show the names', type: 'toggle', default: true },
      { key: 'doshyScenes', label: 'Include scenes made in Doshy', type: 'toggle', default: false },
      variant(['grid', 'Grid'], ['row', 'One row, swipe']),
    ],
  },
  ticker: {
    kind: 'ticker',
    label: 'Alerts and news',
    hint: 'What needs attention: leaks, open doors, notifications and unusual readings.',
    icon: 'siren',
    defaultTitle: 'Alerts',
    defaultSize: 2,
    sizes: S1234,
    needs: 'none',
    emptyMeans: null,
    options: [
      variant(['feed', 'List'], ['line', 'One at a time'], ['marquee', 'Scrolling line']),
      { key: 'alerts', label: 'Home alerts (leaks, open doors)', type: 'toggle', default: true },
      { key: 'notes', label: 'Home Assistant notifications', type: 'toggle', default: true },
      { key: 'anomalies', label: 'Unusual readings', type: 'toggle', default: true },
      { key: 'max', label: 'Show at most', type: 'number', min: 1, max: 20, default: 5 },
    ],
  },
  floorplan: {
    kind: 'floorplan',
    label: 'Floor plan',
    hint: 'Your home from above: rooms glow when their lights are on, with live readings and tappable devices.',
    icon: 'map-trifold',
    defaultTitle: 'Floor plan',
    defaultSize: 4,
    sizes: S1234,
    needs: 'none',
    emptyMeans: null,
    options: [
      { key: 'labels', label: 'Room names', type: 'toggle', default: true },
      { key: 'readings', label: 'Temperature and humidity', type: 'toggle', default: true },
      { key: 'devices', label: 'Device dots', type: 'toggle', default: true },
      { key: 'glow', label: 'Glow rooms with lights on', type: 'toggle', default: true },
    ],
  },
  embed: {
    kind: 'embed',
    label: 'Another dashboard',
    hint: 'Show a tab of another mobile dashboard right here.',
    icon: 'browsers',
    defaultTitle: 'Dashboard',
    defaultSize: 4,
    sizes: S124,
    needs: 'dashboard',
    emptyMeans: null,
    options: [
      {
        hidden: true,
        key: 'dashboard',
        label: 'Dashboard',
        type: 'number',
        min: 0,
        max: 2147483647,
        default: 0,
      },
      { hidden: true, key: 'tab', label: 'Tab', type: 'text', max: 24, default: '' },
    ],
  },
};

export const MOBILE_KINDS = Object.keys(MOBILE_CARDS) as MobileCardKind[];

export const isMobileKind = (v: unknown): v is MobileCardKind =>
  typeof v === 'string' && Object.hasOwn(MOBILE_CARDS, v);

/** The value of a kind option: what the card says, else the registry default. Unknown keys give undefined. */
export function cardOption(
  card: Pick<MobileCard, 'kind' | 'options'>,
  key: string,
): string | number | boolean | undefined {
  const spec = MOBILE_CARDS[card.kind].options.find((o) => o.key === key);
  if (!spec) return undefined;
  const v = card.options?.[key];
  return v !== undefined && typeof v === typeof spec.default ? v : spec.default;
}

/** A shortcut target (stored in a Shortcuts card's `roomIds`): `home` (the 3D home), `map`, `room:<id>`, `mobile:<id>`. Anything else is null. */
export type Shortcut =
  { to: 'home' } | { to: 'map' } | { to: 'room'; id: string } | { to: 'mobile'; id: number };
export function parseShortcut(token: string): Shortcut | null {
  if (token === 'home' || token === 'map') return { to: token };
  const m = /^(room|mobile):(.+)$/.exec(token);
  if (!m) return null;
  if (m[1] === 'mobile')
    return /^[1-9]\d{0,9}$/.test(m[2]) ? { to: 'mobile', id: Number(m[2]) } : null;
  return { to: 'room', id: m[2] };
}
