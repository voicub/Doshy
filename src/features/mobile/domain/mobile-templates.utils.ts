import {
  MAX_ROOMS,
  cleanMobileTabs,
  newCardId,
  newTabId,
  type MobileAccent,
  type MobileCard,
  type MobileCardKind,
  type MobileDashboard,
  type MobileOption,
  type MobileStyle,
  type MobileTab,
} from './mobile-dashboard.model';
import { smartFill, type SmartContext, type SmartRole } from './mobile-smart.utils';
import { STYLE_PRESETS } from './mobile-tabs.utils';
import type { LookPresetId } from './mobile-look.model';

/**
 * Starting points for a new mobile dashboard. A card with no entities shows everything of its kind ("all your lights", src/features/mobile/domain/mobile-cards.utils.ts `emptyMeans`), so a
 * template needs no knowledge of the home: it picks kinds, sizes, tabs and order. Given the live states, cards that need a pick (graph, gauge, stat, sensors) come
 * filled by src/features/mobile/domain/mobile-smart.utils.ts; without them those stay empty and pick for themselves when drawn. When a plan is linked, its rooms are listed in the Rooms card by id. Pure.
 */

export type MobileTemplateId =
  | 'blank'
  | 'command-center'
  | 'energy'
  | 'presence'
  | 'overview'
  | 'lights'
  | 'rooms'
  | 'climate'
  | 'security'
  | 'sensors-table';
export type MobileTemplate = { id: MobileTemplateId; label: string; hint: string; name: string };

export const MOBILE_TEMPLATES: MobileTemplate[] = [
  { id: 'blank', label: 'Blank', hint: 'Start empty and add what you want.', name: 'My dashboard' },
  {
    id: 'command-center',
    label: 'Command Center',
    hint: 'Five tabs side by side: home, energy, people, climate and sensors, filled with your own devices.',
    name: 'Command Center',
  },
  {
    id: 'energy',
    label: 'Energy',
    hint: "Live power flow, today's totals and graphs.",
    name: 'Energy',
  },
  {
    id: 'presence',
    label: 'Presence',
    hint: 'Who is home, a 24 hour timeline and arrivals.',
    name: 'People',
  },
  {
    id: 'overview',
    label: 'Overview',
    hint: 'People, rooms, scenes, lights and climate on one screen.',
    name: 'Overview',
  },
  {
    id: 'lights',
    label: 'Lights',
    hint: 'Every light, with dimming, and your scenes.',
    name: 'Lights',
  },
  {
    id: 'rooms',
    label: 'Rooms',
    hint: 'A tile per room, then lights, climate and blinds.',
    name: 'Rooms',
  },
  {
    id: 'climate',
    label: 'Climate',
    hint: 'Thermostats, sensors and the weather.',
    name: 'Climate',
  },
  {
    id: 'sensors-table',
    label: 'Sensor table',
    hint: 'Every sensor in one sortable table, with the weather on top.',
    name: 'Sensors',
  },
  {
    id: 'security',
    label: 'Security',
    hint: 'Cameras, who is home, doors and windows, blinds.',
    name: 'Security',
  },
];

export const isTemplateId = (v: unknown): v is MobileTemplateId =>
  MOBILE_TEMPLATES.some((t) => t.id === v);

type Size = 1 | 2 | 3 | 4;
/** What a template says about one card beyond its kind and size: which smart role fills it (src/features/mobile/domain/mobile-smart.utils.ts), a fixed title, options and accent. */
type Extra = {
  role?: SmartRole;
  title?: string;
  options?: Record<string, MobileOption>;
  accent?: Exclude<MobileAccent, ''>;
};
type Entry = [MobileCardKind, Size, Extra?];
type Layout = Entry[];
/** [tab name, icon (Phosphor, kebab-case), cards] */
type TabPlan = [string, string, Layout];

const AMBER = 'amber' as const;
const CYAN = 'cyan' as const;
const GREEN = 'green' as const;
const PINK = 'pink' as const;

// Sizes are columns of two: 1 is half a row, 2 a whole row. Half cards come in pairs (`pairUp`), so a row is never left with a hole.
const HOME: Layout = [
  ['clock', 1],
  ['weather', 1, { options: { variant: 'compact' } }],
  ['presence', 2, { title: 'Who is home', options: { variant: 'compact' } }],
  ['ticker', 2, { title: 'Needs attention', options: { variant: 'line' } }],
  ['scenes', 2, { role: 'scenes', options: { variant: 'carousel' } }],
  ['quick', 2, { role: 'quick' }],
  ['lights', 2, { role: 'lights', options: { variant: 'orbs' } }],
  ['rooms', 2],
  ['media', 2, { role: 'media', options: { variant: 'compact' } }],
];
const ENERGY: Layout = [
  ['energyflow', 2, { options: { variant: 'orbit' } }],
  ['stat', 1, { role: 'stat-power', accent: AMBER }],
  ['stat', 1, { role: 'stat-cost', accent: AMBER }],
  ['graph', 2, { role: 'graph-power', accent: AMBER }],
  ['gauge', 1, { role: 'gauge-power', accent: AMBER }],
  ['stat', 1, { role: 'stat-energy', accent: AMBER }],
  ['gauge', 1, { role: 'gauge-battery', accent: GREEN }],
  ['graph', 2, { role: 'graph-devices', accent: AMBER }],
];
const PEOPLE: Layout = [
  ['presence', 2],
  ['sensors', 2, { role: 'sensors-security', accent: PINK }],
  ['cameras', 2, { role: 'cameras', options: { variant: 'carousel' } }],
  ['shortcuts', 2, { role: 'shortcuts' }],
];
const CLIMATE: Layout = [
  ['climate', 2, { role: 'climate', accent: CYAN, options: { variant: 'ring' } }],
  ['gauge', 1, { role: 'gauge-temperature', accent: CYAN }],
  ['gauge', 1, { role: 'gauge-humidity', accent: CYAN }],
  ['graph', 2, { role: 'graph-climate', accent: CYAN }],
  ['weather', 2, { options: { variant: 'week' } }],
  ['stat', 1, { role: 'stat-outdoor', accent: CYAN }],
  ['stat', 1, { role: 'stat-air', accent: GREEN }],
  ['graph', 2, { role: 'graph-pressure', accent: CYAN }],
  ['graph', 2, { role: 'graph-air', accent: GREEN }],
  ['covers', 2, { role: 'covers' }],
];
const SENSORS: Layout = [
  ['sensors', 2, { role: 'sensors-temperature', accent: GREEN }],
  ['sensors', 2, { role: 'sensors-humidity', accent: CYAN }],
  ['sensors', 2, { role: 'sensors-other', accent: GREEN }],
  ['table', 2, { role: 'table', accent: GREEN }],
];

const PLANS: Record<MobileTemplateId, TabPlan[]> = {
  blank: [['Home', 'house', []]],
  'command-center': [
    ['Home', 'house', HOME],
    ['Energy', 'lightning', ENERGY],
    ['People', 'users-three', PEOPLE],
    ['Climate', 'thermometer', CLIMATE],
    ['Sensors', 'gauge', SENSORS],
  ],
  energy: [['Energy', 'lightning', ENERGY]],
  presence: [['People', 'users-three', PEOPLE]],
  overview: [
    [
      'Overview',
      'house',
      [
        ['people', 2],
        ['weather', 2],
        ['rooms', 2],
        ['scenes', 2, { options: { variant: 'carousel' } }],
        ['lights', 2, { options: { variant: 'orbs' } }],
        ['climate', 2, { options: { variant: 'ring' } }],
        ['table', 4],
      ],
    ],
  ],
  lights: [
    [
      'Lights',
      'lightbulb',
      [
        ['scenes', 2, { options: { variant: 'posters' } }],
        ['lights', 2, { options: { variant: 'orbs' } }],
        ['rooms', 2],
      ],
    ],
  ],
  rooms: [
    [
      'Rooms',
      'squares-four',
      [
        ['rooms', 2, { options: { variant: 'orbs' } }],
        ['lights', 2],
        ['climate', 2],
        ['covers', 2],
      ],
    ],
  ],
  climate: [
    [
      'Climate',
      'thermometer',
      [
        ['climate', 2, { role: 'climate' }],
        ['gauge', 1, { role: 'gauge-temperature' }],
        ['gauge', 1, { role: 'gauge-humidity' }],
        ['weather', 2],
        ['graph', 2, { role: 'graph-climate' }],
        ['sensors', 2, { role: 'sensors-climate' }],
      ],
    ],
  ],
  'sensors-table': [
    [
      'Sensors',
      'gauge',
      [
        ['weather', 2],
        ['table', 4],
      ],
    ],
  ],
  security: [
    [
      'Security',
      'shield-check',
      [
        ['cameras', 2, { role: 'cameras' }],
        ['people', 2],
        ['sensors', 2, { role: 'sensors-security' }],
        ['covers', 2, { role: 'covers' }],
      ],
    ],
  ],
};

/** Templates that read best with a softer, roomier look; the command center gets the glowing one. */
const BOLD: ReadonlySet<MobileTemplateId> = new Set(['energy', 'presence']);
const preset = (id: 'airy' | 'balanced' | 'neon'): MobileStyle =>
  STYLE_PRESETS.find((p) => p.id === id)?.style ?? STYLE_PRESETS[1].style;

/** The look each template starts with (the Look studio changes it afterwards). */
const TEMPLATE_LOOK: Record<MobileTemplateId, LookPresetId> = {
  blank: 'aurora',
  'command-center': 'cyber-neon',
  energy: 'synthwave',
  presence: 'holo-glass',
  overview: 'aurora',
  lights: 'candy-pop',
  rooms: 'paper-light',
  climate: 'sunset-mesh',
  security: 'midnight-ink',
  'sensors-table': 'terminal-green',
};

/** `parent`: an alcove or threshold of another room; it counts as part of that room, so the Rooms card does not list it again. */
export type TemplateRoom = { id: string; name: string; parent?: string };

/** A run of half-width cards must be even, or the last one has an empty half beside it: that one takes the whole row. */
function pairUp(cards: MobileCard[]): MobileCard[] {
  const out = [...cards];
  let run = 0;
  for (let i = 0; i <= out.length; i++) {
    if (i < out.length && out[i].size === 1) run++;
    else {
      if (run % 2 === 1) out[i - 1] = { ...out[i - 1], size: 2 };
      run = 0;
    }
  }
  return out;
}

/**
 * One planned card. With `smart` (the live states), a card with a role takes the entities, title and options the home's own data gives it, and is left out when the
 * home has nothing for it ("never invent"); without, the card keeps its kind's "everything of that kind" or a pick-free auto mode.
 */
function cardOf(
  [kind, size, extra]: Entry,
  roomIds: string[],
  smart?: SmartContext,
): MobileCard | null {
  const e: Extra = extra ?? {};
  const fill = smart && e.role ? smartFill(e.role, smart) : undefined;
  if (smart && e.role && !fill) return null;
  const rooms = kind === 'rooms' ? roomIds : (fill?.roomIds ?? []);
  const options = { ...fill?.options, ...e.options };
  const title = e.title ?? fill?.title;
  return {
    id: newCardId(),
    kind,
    size,
    ...(title ? { title } : {}),
    ...(fill?.entities?.length ? { entities: fill.entities } : {}),
    ...(rooms.length ? { roomIds: rooms } : {}),
    ...(Object.keys(options).length ? { options } : {}),
    ...(e.accent ? { accent: e.accent } : {}),
  };
}

/** What a template starts a dashboard from. */
export type BuiltTemplate = Pick<
  MobileDashboard,
  'name' | 'icon' | 'columns' | 'tabs' | 'layout' | 'style' | 'motion' | 'view' | 'accent' | 'look'
>;

/**
 * The starting name, icon, columns, tabs and look of a template. `rooms`: the linked plan's rooms (the Rooms card lists them by id; none = it follows Home Assistant's
 * areas). `smart`: the home's live states and energy sources; cards then come filled with the home's own entities (src/features/mobile/domain/mobile-smart.utils.ts) and cards the home has nothing
 * for are left out. Without it the result is the same for every home.
 */
export function buildTemplate(
  id: MobileTemplateId,
  rooms: readonly TemplateRoom[] = [],
  smart?: SmartContext,
): BuiltTemplate {
  const meta = MOBILE_TEMPLATES.find((t) => t.id === id) ?? MOBILE_TEMPLATES[0];
  const roomIds = rooms
    .filter((r) => !r.parent)
    .map((r) => r.id)
    .slice(0, MAX_ROOMS);
  const ctx = smart && { ...smart, rooms: smart.rooms ?? rooms };
  const tabs: MobileTab[] = PLANS[meta.id].map(([name, icon, cards]) => ({
    id: newTabId(),
    name,
    icon,
    cards: pairUp(cards.flatMap((c) => cardOf(c, roomIds, ctx) ?? [])),
  }));
  return {
    name: meta.name,
    icon: 'house',
    columns: 2,
    tabs: cleanMobileTabs(tabs),
    layout: meta.id === 'command-center' ? 'split' : 'tabs',
    style: preset(meta.id === 'command-center' ? 'neon' : BOLD.has(meta.id) ? 'airy' : 'balanced'),
    motion: 'full',
    view: meta.id === 'sensors-table' ? 'table' : meta.id === 'overview' ? 'both' : 'cards',
    accent: meta.id === 'command-center' ? 'cyan' : '',
    look: { preset: TEMPLATE_LOOK[meta.id] },
  };
}
