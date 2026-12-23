// What the mobile viewer needs to know that is not drawing: which entities a card shows, the room tiles, and the plain words for a state (docs/mobile.md).
// Pure: no React, no fetch. The cards in src/features/mobile/presentation read these and only draw.
import { entitiesOfRoom, type HaArea } from '@/features/devices/domain/ha-areas.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { MobileCard } from './mobile-dashboard.model';
import { MOBILE_CARDS } from './mobile-cards.utils';
import { autoFill } from './mobile-smart.utils';
import { roomItems, roomLightEntities } from '@/features/plans/domain/rooms.utils';
import { scenesOf } from '@/features/scenes/domain/scenes.utils';
import type {
  Item,
  Level,
  Opening,
  Plan,
  Pt,
  Room,
  Wall,
} from '@/features/plans/domain/plan.model';

// ---- the plan a dashboard is linked to -------------------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const strings = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((a): a is string => typeof a === 'string') : undefined;
/** How much of a plan the viewer reads: a hand-edited or huge file must not stall a phone. */
const MAX_ROOMS = 500;
const MAX_WALLS = 2000;
const MAX_OPENINGS = 2000;
const MAX_ITEMS = 4000;

function roomOf(r: unknown): Room | null {
  if (!isObj(r) || !str(r.id) || typeof r.name !== 'string') return null;
  return {
    id: String(r.id),
    name: r.name,
    x: num(r.x),
    y: num(r.y),
    w: num(r.w),
    h: num(r.h),
    color: '#ffffff',
    floor: 'wood',
    tempEntity: str(r.tempEntity),
    humidityEntity: str(r.humidityEntity),
    parent: str(r.parent),
    level: str(r.level),
    areas: strings(r.areas),
    presenceEntities: strings(r.presenceEntities),
    powerEntities: strings(r.powerEntities),
    fans: strings(r.fans),
  };
}
const itemOf = (i: unknown): Item | null =>
  isObj(i) && str(i.id) && str(i.kind)
    ? {
        id: String(i.id),
        kind: String(i.kind),
        x: num(i.x),
        y: num(i.y),
        rot: num(i.rot),
        w: Math.max(0, num(i.w)),
        d: Math.max(0, num(i.d)),
        h: 0,
        entity: str(i.entity),
        level: str(i.level),
        ...(isObj(i.mount)
          ? { mount: { rack: String(i.mount.rack ?? ''), u: num(i.mount.u) } }
          : {}),
      }
    : null;
const ptOf = (p: unknown): Pt | null =>
  isObj(p) && typeof p.x === 'number' && typeof p.y === 'number'
    ? Number.isFinite(p.x + p.y)
      ? { x: p.x, y: p.y }
      : null
    : null;
/** A wall as the floor plan draws it: its two ends, its thickness and height when set, and its level. */
function wallOf(w: unknown): Wall | null {
  if (!isObj(w) || !str(w.id)) return null;
  const a = ptOf(w.a);
  const b = ptOf(w.b);
  if (!a || !b) return null;
  const thickness = num(w.thickness);
  const height = num(w.height);
  return {
    id: String(w.id),
    a,
    b,
    style: 'plaster',
    ...(thickness > 0 ? { thickness } : {}),
    ...(height > 0 ? { height } : {}),
    level: str(w.level),
  };
}
/** A door or window as a gap or tick on its wall. Other kinds of opening are dropped. */
function openingOf(o: unknown): Opening | null {
  if (!isObj(o) || !str(o.id) || !str(o.wallId) || (o.type !== 'door' && o.type !== 'window'))
    return null;
  return {
    id: String(o.id),
    wallId: String(o.wallId),
    t: Math.min(1, Math.max(0, num(o.t))),
    width: Math.max(0, num(o.width)),
    type: o.type,
    sill: 0,
    height: 0,
    level: str(o.level),
  };
}
const levelOf = (l: unknown): Level | null =>
  isObj(l) && str(l.id) && typeof l.name === 'string'
    ? { id: String(l.id), name: l.name, elevation: num(l.elevation), height: num(l.height) }
    : null;
const list = <T>(raw: unknown, f: (v: unknown) => T | null, max = Infinity): T[] =>
  Array.isArray(raw) ? raw.slice(0, max).flatMap((v) => f(v) ?? []) : [];

/** The parts of a saved plan the viewer reads (rooms, walls, doors and windows, furniture, levels, Doshy scenes), from the server's JSON. Null when it is not a plan. */
export function planViewOf(raw: unknown): Plan | null {
  if (!isObj(raw) || !Array.isArray(raw.rooms) || !Array.isArray(raw.items)) return null;
  const levels = list(raw.levels, levelOf);
  return {
    walls: list(raw.walls, wallOf, MAX_WALLS),
    openings: list(raw.openings, openingOf, MAX_OPENINGS),
    rooms: list(raw.rooms, roomOf, MAX_ROOMS),
    items: list(raw.items, itemOf, MAX_ITEMS),
    ...(levels.length ? { levels } : {}),
    scenes: scenesOf(raw.scenes),
  };
}

// ---- which entities a card shows -------------------------------------------------------------------------------------------

export type Home = {
  states: Readonly<Record<string, HAState>>;
  /** the linked plan (null: Home Assistant areas only) */
  plan: Plan | null;
  areas: HaArea[];
  entityArea: Readonly<Record<string, string | null>>;
};

/** How many a card that follows "everything of its kind" lists at most: a phone does not need 300 lights in one card. */
/** The page that shows dashboard `id` (add `?embed=1` for Home Assistant's sidebar). */
export const mobilePath = (id: number) => `/m/${id}`;

export const ALL_CAP = 40;

export const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));
export const nameOf = (id: string, states: Home['states']): string =>
  states[id]?.attributes.friendly_name ?? id;
const byName = (states: Home['states']) => (a: string, b: string) =>
  nameOf(a, states).localeCompare(nameOf(b, states), undefined, { numeric: true });

/** Entities in a room of the plan (linked furniture and the room's Home Assistant areas), or in the Home Assistant area with this id. */
function inScope(token: string, home: Home): string[] {
  const { plan } = home;
  const room = plan?.rooms.find((r) => r.id === token);
  if (plan && room) {
    const linked = roomItems(plan, room).flatMap((i) => (i.entity ? [i.entity] : []));
    return [
      ...new Set([
        ...linked,
        ...entitiesOfRoom(plan, room, home.entityArea, home.states, home.areas),
      ]),
    ];
  }
  return Object.keys(home.entityArea).filter((id) => home.entityArea[id] === token);
}

/**
 * The entities of a card, in the order shown. Picked ones first of all (even when Home Assistant lost them: the tile says so), else those of the picked rooms,
 * else everything of the kind when the registry says the card may (`emptyMeans`), capped at ALL_CAP.
 */
export function cardEntities(card: MobileCard, home: Home): string[] {
  const spec = MOBILE_CARDS[card.kind];
  if (card.entities?.length) return card.entities;
  const domains = spec.domains;
  if (!domains) return [];
  const live = (id: string) => domains.includes(domainOf(id)) && !!home.states[id];
  const sort = byName(home.states);
  if (card.roomIds?.length)
    return [...new Set(card.roomIds.flatMap((t) => inScope(t, home)))]
      .filter(live)
      .sort(sort)
      .slice(0, ALL_CAP);
  if (spec.emptyMeans === null) return [];
  const all = Object.keys(home.states).filter(live).sort(sort);
  return card.kind === 'weather' ? all.slice(0, 1) : all.slice(0, ALL_CAP);
}

/**
 * The card to draw: itself, or for a Graph, Gauge, Stat or Sensors card with nothing picked the best pick the home offers (src/features/mobile/domain/mobile-smart.utils.ts), so it is never an empty
 * box. `auto` says so, for the small "Auto: change in the editor" line. What the card sets itself (options) always wins over the pick's defaults.
 */
export function autoCard(card: MobileCard, home: Home): { card: MobileCard; auto: boolean } {
  const fill = autoFill(card, { states: home.states });
  if (!fill?.entities?.length) return { card, auto: false };
  return {
    card: { ...card, entities: fill.entities, options: { ...fill.options, ...card.options } },
    auto: true,
  };
}

// ---- words for a state -----------------------------------------------------------------------------------------------------

export const isGone = (st?: HAState): boolean =>
  !st || st.state === 'unavailable' || st.state === 'unknown';
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plain = (s: string) => cap(s.replace(/[_-]+/g, ' ').trim());

/** A number for a tile: one decimal under 100, whole above, no trailing zero. Not a number: null. */
export function shortNumber(raw: unknown): string | null {
  const n =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : NaN;
  if (!Number.isFinite(n)) return null;
  return String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
}

const TIGHT_UNIT = /^(°.?|%)$/;
/** "21.5°C", "48%", "230 V": the unit hugs degrees and percent only. */
export const withUnit = (value: string, unit?: string): string =>
  unit ? (TIGHT_UNIT.test(unit) ? `${value}${unit}` : `${value} ${unit}`) : value;

/** The reading of a sensor or the current temperature of a thermostat, or null. */
export function readNumber(st?: HAState): number | null {
  if (!st || isGone(st)) return null;
  const v =
    domainOf(st.entity_id) === 'climate' ? st.attributes.current_temperature : Number(st.state);
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** "21.5°C" for a temperature or humidity source, or undefined. */
export function readingText(st?: HAState): string | undefined {
  const n = readNumber(st);
  if (n === null || !st) return undefined;
  return withUnit(
    shortNumber(n) ?? '',
    domainOf(st.entity_id) === 'climate'
      ? (st.attributes.temperature_unit ?? '°C')
      : st.attributes.unit_of_measurement,
  );
}

const OPEN_WORDS: Record<string, [string, string]> = {
  door: ['Open', 'Closed'],
  window: ['Open', 'Closed'],
  garage_door: ['Open', 'Closed'],
  opening: ['Open', 'Closed'],
  motion: ['Motion', 'Clear'],
  occupancy: ['Someone here', 'Empty'],
  presence: ['Someone here', 'Empty'],
  moisture: ['Wet', 'Dry'],
  smoke: ['Smoke!', 'Clear'],
  gas: ['Gas!', 'Clear'],
  lock: ['Unlocked', 'Locked'],
  plug: ['Plugged in', 'Unplugged'],
  battery: ['Low', 'OK'],
  connectivity: ['Connected', 'Offline'],
};

/** The state in words a non-expert understands: "Open", "Away", "21.5°C", "Playing". */
export function stateWords(st?: HAState): string {
  if (!st) return 'Not found';
  if (isGone(st)) return 'Unavailable';
  const domain = domainOf(st.entity_id);
  const unit = st.attributes.unit_of_measurement;
  switch (domain) {
    case 'person':
    case 'device_tracker':
      return peopleWords(st);
    case 'binary_sensor': {
      const pair = OPEN_WORDS[st.attributes.device_class ?? ''];
      return pair ? pair[st.state === 'on' ? 0 : 1] : st.state === 'on' ? 'On' : 'Off';
    }
    case 'sensor':
      return withUnit(shortNumber(st.state) ?? plain(st.state), unit);
    case 'climate':
      return readingText(st) ?? plain(st.state);
    case 'cover':
      return (
        plain(st.state) +
        (typeof st.attributes.current_position === 'number' &&
        st.state === 'open' &&
        st.attributes.current_position < 100
          ? ` ${Math.round(st.attributes.current_position)}%`
          : '')
      );
    case 'light':
      return st.state === 'on' && typeof st.attributes.brightness === 'number'
        ? `${brightnessPct(st)}%`
        : plain(st.state);
    case 'media_player':
      return st.state === 'playing' ? (st.attributes.media_title ?? 'Playing') : plain(st.state);
    case 'scene':
    case 'script':
      return 'Tap to run';
    case 'weather':
      return weatherWords(st.state);
    default:
      return plain(st.state);
  }
}

/** Home, Away, or the zone's name ("work" -> "Work"). */
export function peopleWords(st: HAState): string {
  if (isGone(st)) return 'Unknown';
  return st.state === 'home' ? 'Home' : st.state === 'not_home' ? 'Away' : plain(st.state);
}

/** At home (person or tracker). */
export const isHome = (st?: HAState): boolean => st?.state === 'home';

/** "partlycloudy" -> "Partly cloudy". */
export function weatherWords(condition: string): string {
  const known: Record<string, string> = {
    partlycloudy: 'Partly cloudy',
    'clear-night': 'Clear night',
    lightning: 'Thunderstorm',
    'lightning-rainy': 'Thunderstorm',
    pouring: 'Heavy rain',
    snowy: 'Snow',
    'snowy-rainy': 'Sleet',
    exceptional: 'Unusual weather',
  };
  return known[condition] ?? plain(condition);
}

/** The first letters of a name, for an avatar: "Anna Maria" -> "AM". */
export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

// ---- lights, covers, media -------------------------------------------------------------------------------------------------

/** Brightness 0..100 (0 when off; a light that reports none counts as full). */
export function brightnessPct(st?: HAState): number {
  if (!st || st.state !== 'on') return 0;
  const b = st.attributes.brightness;
  return typeof b === 'number' ? Math.max(1, Math.min(100, Math.round((b / 255) * 100))) : 100;
}

export const canDim = (st?: HAState): boolean =>
  !!st &&
  st.state !== 'unavailable' &&
  (st.attributes.supported_color_modes ?? []).some((m) => m !== 'onoff');

/** The cover is shut (or closing). */
export const isShut = (st?: HAState): boolean => st?.state === 'closed' || st?.state === 'closing';

/** One line for a player: "Title - Artist", or its state. */
export function mediaLine(st?: HAState): string {
  if (!st || isGone(st)) return stateWords(st);
  const t = st.attributes.media_title;
  if (!t || st.state === 'off') return plain(st.state);
  return st.attributes.media_artist ? `${t} - ${st.attributes.media_artist}` : t;
}

// ---- room tiles ------------------------------------------------------------------------------------------------------------

export type RoomTile = {
  id: string;
  name: string;
  temp?: string;
  humidity?: string;
  lights: string[];
  lightsOn: number;
};

/** Sensors that sit in a room but do not measure its air (a Zigbee chip, a freezer, the water boiler): never taken as "the room's temperature" by guess. */
const NOT_ROOM_AIR =
  /chip|cpu|core|processor|soc\b|battery|server|nas\b|water|boiler|heater|freezer|fridge|pool|outdoor|outside|soil|device/i;

const sensorOf = (
  ids: string[],
  states: Home['states'],
  deviceClass: string,
): HAState | undefined =>
  [...ids]
    .sort()
    .map((id) => states[id])
    .find(
      (s) =>
        s &&
        domainOf(s.entity_id) === 'sensor' &&
        s.attributes.device_class === deviceClass &&
        !isGone(s) &&
        !NOT_ROOM_AIR.test(`${s.entity_id} ${s.attributes.friendly_name ?? ''}`),
    );

function tileOf(
  id: string,
  name: string,
  ids: string[],
  home: Home,
  temp?: string,
  humidity?: string,
): RoomTile {
  const { states } = home;
  const lights = ids.filter((e) => domainOf(e) === 'light' && states[e]).sort(byName(states));
  return {
    id,
    name,
    lights,
    lightsOn: lights.filter((e) => states[e]?.state === 'on').length,
    temp:
      readingText(temp ? states[temp] : undefined) ??
      readingText(sensorOf(ids, states, 'temperature')) ??
      readingText(ids.map((e) => states[e]).find((s) => s && domainOf(s.entity_id) === 'climate')),
    humidity:
      readingText(humidity ? states[humidity] : undefined) ??
      readingText(sensorOf(ids, states, 'humidity')),
  };
}

/** One tile per room: the picked ones in the picked order, else every room of the plan, else every Home Assistant area that has a light or a reading. */
export function roomTiles(card: Pick<MobileCard, 'roomIds'>, home: Home): RoomTile[] {
  const { plan, areas } = home;
  const one = (token: string): RoomTile | null => {
    const room = plan?.rooms.find((r) => r.id === token);
    if (plan && room)
      return tileOf(
        room.id,
        room.name,
        [...new Set([...roomLightEntities(plan, room), ...inScope(room.id, home)])],
        home,
        room.tempEntity,
        room.humidityEntity,
      );
    const area = areas.find((a) => a.id === token);
    return area ? tileOf(area.id, area.name, inScope(area.id, home), home) : null;
  };
  if (card.roomIds?.length) return card.roomIds.flatMap((t) => one(t) ?? []);
  if (plan) return plan.rooms.filter((r) => !r.parent).flatMap((r) => one(r.id) ?? []);
  return areas
    .flatMap((a) => one(a.id) ?? [])
    .filter((t) => t.lights.length || t.temp || t.humidity);
}

// ---- generic tiles ---------------------------------------------------------------------------------------------------------

export type TileAction = 'toggle' | 'cover' | 'scene' | 'none';
const TOGGLE_DOMAINS = [
  'light',
  'switch',
  'input_boolean',
  'fan',
  'automation',
  'humidifier',
  'vacuum',
  'remote',
  'water_heater',
  'media_player',
  'climate',
];

/** What a tap on a generic tile does, by what the entity is. */
export function actionOf(entity: string): TileAction {
  const d = domainOf(entity);
  return d === 'cover'
    ? 'cover'
    : d === 'scene' || d === 'script'
      ? 'scene'
      : TOGGLE_DOMAINS.includes(d)
        ? 'toggle'
        : 'none';
}

/** The tile is "lit": on, open, playing, home. */
export const isLit = (st?: HAState): boolean =>
  !!st &&
  !isGone(st) &&
  [
    'on',
    'open',
    'opening',
    'playing',
    'home',
    'heat',
    'cool',
    'heat_cool',
    'auto',
    'cleaning',
  ].includes(st.state);

// ---- covers ------------------------------------------------------------------------------------------------------------------

/** Which buttons a cover really has (its `supported_features` bits: open 1, close 2, stop 8); one that does not say gets all three. */
export function coverCan(st?: HAState): { open: boolean; close: boolean; stop: boolean } {
  const f = st?.attributes.supported_features;
  if (typeof f !== 'number') return { open: true, close: true, stop: true };
  return { open: (f & 1) !== 0, close: (f & 2) !== 0, stop: (f & 8) !== 0 };
}

// ---- time of day and weather mood ------------------------------------------------------------------------------------------

export type DayPart = 'morning' | 'day' | 'evening' | 'night';
/** The part of the day an hour (0..23) belongs to. */
export const dayPart = (hour: number): DayPart =>
  hour >= 5 && hour < 11
    ? 'morning'
    : hour >= 11 && hour < 17
      ? 'day'
      : hour >= 17 && hour < 22
        ? 'evening'
        : 'night';

const GREETING: Record<DayPart, string> = {
  morning: 'Good morning',
  day: 'Hello',
  evening: 'Good evening',
  night: 'Good night',
};
export const greeting = (hour: number): string => GREETING[dayPart(hour)];

/** What the sky looks like, for the weather card's backdrop and the page's colours. */
export type Mood = 'clear' | 'night' | 'cloud' | 'rain' | 'snow' | 'storm' | 'fog' | 'wind';
const MOODS: Record<string, Mood> = {
  sunny: 'clear',
  'clear-night': 'night',
  partlycloudy: 'cloud',
  cloudy: 'cloud',
  rainy: 'rain',
  pouring: 'rain',
  snowy: 'snow',
  'snowy-rainy': 'snow',
  hail: 'snow',
  lightning: 'storm',
  'lightning-rainy': 'storm',
  fog: 'fog',
  windy: 'wind',
  'windy-variant': 'wind',
  exceptional: 'cloud',
};
/** The sky for a Home Assistant weather condition; a sunny sky seen at night is a clear night. */
export function weatherMood(condition: string | undefined, night = false): Mood {
  const m = MOODS[condition ?? ''] ?? 'cloud';
  return night && m === 'clear' ? 'night' : m;
}

// ---- weather words ---------------------------------------------------------------------------------------------------------

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** A bearing in degrees as a compass point ("N", "SW"). */
export const compass = (deg: number): string =>
  POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** The UV index in the words people know. */
export const uvWords = (uv: number): string =>
  uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme';

/** A forecast time (ISO; a date alone for daily rows) as a local Date. */
export const forecastDate = (iso: string): Date =>
  new Date(iso.length === 10 ? `${iso}T12:00` : iso);

/** "Today", "Tomorrow", "Mon". */
export function dayLabel(iso: string, now: Date): string {
  const d = forecastDate(iso);
  const days = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  );
  return days === 0
    ? 'Today'
    : days === 1
      ? 'Tomorrow'
      : d.toLocaleDateString(undefined, { weekday: 'short' });
}

/** Where a day's low-high bar sits inside the whole week's range, as percentages. */
export function rangeBar(
  low: number | null,
  high: number | null,
  min: number,
  max: number,
): { left: number; width: number } {
  if (low === null && high === null) return { left: 0, width: 0 };
  const span = max - min || 1;
  const lo = low ?? high ?? min;
  const hi = high ?? low ?? max;
  return {
    left: Math.round(((lo - min) / span) * 100),
    width: Math.max(6, Math.round(((hi - lo) / span) * 100)),
  };
}

/** The weather and daylight as one short string ("rainy|1", night = 1), so a store selector that returns it only re-renders when the sky itself changes. */
export function skyKey(states: Home['states']): string {
  let condition = '';
  for (const id in states)
    if (id.startsWith('weather.')) {
      condition = states[id].state;
      break;
    }
  return `${condition}|${states['sun.sun']?.state === 'below_horizon' ? 1 : 0}`;
}
