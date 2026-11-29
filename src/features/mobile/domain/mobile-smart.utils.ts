// Smart fill for mobile dashboards (docs/mobile.md): which of the home's own entities belong on which card. A template names a *role* ("the power graph", "the indoor
// temperature gauge") and this module picks the entities for it from the live states and the owner's energy sources; the viewer uses the same picks for a graph,
// gauge, stat or sensors card that has nothing picked. Never invents an entity: no match gives null. Pure: no React, no Home Assistant; deterministic (the same
// states always give the same picks, in the same order).
import type { EnergySources } from '@/features/energy/domain/energy.utils';
import type { EnergyGuess } from '@/features/energy/domain/energy-prefs.utils';
import type { MobileCard, MobileOption } from './mobile-dashboard.model';

/** The bits of a Home Assistant state this module reads (a `HAState` fits). */
export type SmartState = {
  state: string;
  attributes: { friendly_name?: string; unit_of_measurement?: string; device_class?: string };
};
export type SmartStates = Readonly<Record<string, SmartState | undefined>>;
export type SmartContext = {
  states: SmartStates;
  /** The owner's energy sources (Doshy's Energy panel or Home Assistant's own setup): used first, when those sensors exist. */
  energy?: EnergyGuess;
  /** The linked plan's rooms, in order: sensors named after a room come first and in that order. */
  rooms?: readonly { id: string; name: string }[];
  /** The other mobile dashboards (for the Shortcuts card). */
  dashboards?: readonly { id: number; name: string }[];
  /** Observed highest value per entity (from history); sets a gauge's top. Without it the top is a round number above the reading. */
  peaks?: Readonly<Record<string, number>>;
};

export type SmartRole =
  | 'graph-power'
  | 'graph-devices'
  | 'graph-climate'
  | 'graph-pressure'
  | 'graph-air'
  | 'gauge-power'
  | 'gauge-temperature'
  | 'gauge-humidity'
  | 'gauge-battery'
  | 'gauge-air'
  | 'stat-power'
  | 'stat-cost'
  | 'stat-outdoor'
  | 'stat-humidity'
  | 'stat-energy'
  | 'stat-air'
  | 'sensors-climate'
  | 'sensors-temperature'
  | 'sensors-humidity'
  | 'sensors-all'
  | 'sensors-other'
  | 'sensors-security'
  | 'table'
  | 'cameras'
  | 'climate'
  | 'covers'
  | 'media'
  | 'scenes'
  | 'lights'
  | 'quick'
  | 'shortcuts';

/** What a role decides about a card: its title, entities, shortcut targets and kind options. */
export type SmartFill = {
  title?: string;
  entities?: string[];
  roomIds?: string[];
  options?: Record<string, MobileOption>;
};

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));
const hayOf = (id: string, st: SmartState): string =>
  `${id} ${st.attributes.friendly_name ?? ''}`.toLowerCase();
const isGone = (st?: SmartState): boolean =>
  !st || st.state === 'unavailable' || st.state === 'unknown';
const finite = (raw: string): number | null => {
  const t = raw.trim();
  const n = t === '' ? NaN : Number(t);
  return Number.isFinite(n) ? n : null;
};

// ---- numeric sensors ------------------------------------------------------------------------------------------------------

type Cat =
  | 'temperature'
  | 'humidity'
  | 'pressure'
  | 'co2'
  | 'air'
  | 'illuminance'
  | 'power'
  | 'energy'
  | 'battery'
  | 'money';
/** Sensors that are about the machine or the radio, not the home: left out of every pick. */
const NOISE =
  /link_?quality|up_?time|last_seen|last_active|\brssi\b|_rssi|signal|\blqi\b|\bping\b|latency|firmware|serial|meter_id|_id$|threshold|version|boot|device_temp|chip_temp|\bcpu\b|_cpu|memory|disk|\bswap\b|docker|backup|network|filesystem|\bram\b|processor|package_upgrades|_errors|progress|elapsed|storage|displays|cycle|vibration|poe/;
/** A phone, laptop or tablet: its battery and steps are not the home's. */
const PERSONAL = /iphone|ipad|laptop|macbook|note9|android|smartphone|\bphone\b/;
const OUTDOOR = /outside|outdoor|exterior|external|garden|balcony|weather|forecast|\bsun\b/;
const AIR_CLASSES = new Set([
  'aqi',
  'pm1',
  'pm25',
  'pm10',
  'volatile_organic_compounds',
  'volatile_organic_compounds_parts',
  'nitrogen_dioxide',
  'ozone',
]);
const CLASS_CAT: Record<string, Cat> = {
  power: 'power',
  energy: 'energy',
  temperature: 'temperature',
  humidity: 'humidity',
  pressure: 'pressure',
  atmospheric_pressure: 'pressure',
  battery: 'battery',
  illuminance: 'illuminance',
  carbon_dioxide: 'co2',
  monetary: 'money',
};
const UNIT_CAT: Record<string, Cat> = {
  W: 'power',
  kW: 'power',
  kWh: 'energy',
  Wh: 'energy',
  '°C': 'temperature',
  '°F': 'temperature',
  hPa: 'pressure',
  mbar: 'pressure',
  lx: 'illuminance',
  ppm: 'co2',
};
/** The order a list of mixed readings reads in. */
const CAT_ORDER: Cat[] = [
  'temperature',
  'humidity',
  'pressure',
  'co2',
  'air',
  'illuminance',
  'power',
  'energy',
  'money',
  'battery',
];

type Sensor = {
  id: string;
  name: string;
  n: number;
  unit: string;
  cat: Cat | null;
  outdoor: boolean;
  rank: number;
};

const catOf = (st: SmartState): Cat | null => {
  const cls = st.attributes.device_class ?? '';
  if (AIR_CLASSES.has(cls)) return 'air';
  return (
    CLASS_CAT[cls] ?? (cls ? null : (UNIT_CAT[st.attributes.unit_of_measurement ?? ''] ?? null))
  );
};

/**
 * Every sensor worth showing: `sensor.*` whose state is a finite number, with a unit or a device class, that is not noise (link quality, uptime, a chip's own temperature,
 * a server's CPU) and not a phone's. Ordered by kind of reading, then name, then id. `rooms` puts room-named sensors first, in the room order.
 */
export function usefulSensors(
  states: SmartStates,
  rooms: readonly { name: string }[] = [],
): Sensor[] {
  const names = rooms.map((r) => r.name.toLowerCase()).filter(Boolean);
  const out: Sensor[] = [];
  for (const [id, st] of Object.entries(states)) {
    if (!st || domainOf(id) !== 'sensor' || isGone(st)) continue;
    const n = finite(st.state);
    const unit = st.attributes.unit_of_measurement ?? '';
    if (n === null || (!unit && !st.attributes.device_class)) continue;
    const hay = hayOf(id, st);
    if (NOISE.test(hay) || PERSONAL.test(hay)) continue;
    const cat = catOf(st);
    if (cat === 'battery' && (n < 0 || n > 100)) continue; // a battery is a percentage; a UPS reporting 170 is not
    const room = names.findIndex((r) => hay.includes(r));
    out.push({
      id,
      name: st.attributes.friendly_name ?? id,
      n,
      unit,
      cat,
      outdoor: OUTDOOR.test(hay),
      rank: (cat ? CAT_ORDER.indexOf(cat) : CAT_ORDER.length) * 1000 + (room < 0 ? 999 : room),
    });
  }
  return out.sort(
    (a, b) => a.rank - b.rank || cmp(a.name.toLowerCase(), b.name.toLowerCase()) || cmp(a.id, b.id),
  );
}

const ofCat = (list: Sensor[], cat: Cat): Sensor[] => list.filter((s) => s.cat === cat);
const MEAN = /mean|average|\bavg\b|indoor|inside|whole|all[ _]rooms|home[ _](temp|hum)/;
/** The one reading that stands for the inside of the home: an average if there is one, else the first room. */
const indoorOf = (list: Sensor[], cat: Cat): Sensor | undefined => {
  const inside = ofCat(list, cat).filter((s) => !s.outdoor);
  return inside.find((s) => MEAN.test(`${s.id} ${s.name}`.toLowerCase())) ?? inside[0];
};
const outdoorOf = (list: Sensor[], cat: Cat): Sensor | undefined =>
  ofCat(list, cat).find((s) => s.outdoor);

// ---- power sources ----------------------------------------------------------------------------------------------------------

type Power = { id: string; name: string; w: number; hay: string };
const WATTS: Record<string, number> = { W: 1, kW: 1000 };
const powerSensors = (states: SmartStates): Power[] =>
  usefulSensors(states).flatMap((s) =>
    s.cat === 'power' && s.unit in WATTS
      ? [{ id: s.id, name: s.name, w: s.n * WATTS[s.unit], hay: `${s.id} ${s.name}`.toLowerCase() }]
      : [],
  );

const score = (p: Power, tiers: RegExp[]): number => {
  const i = tiers.findIndex((t) => t.test(p.hay));
  return i < 0 ? 0 : tiers.length - i;
};
/** The best power sensor for a job: highest tier of name match, then the larger reading (a whole-home meter beats a plug), then the id. */
const bestPower = (
  list: Power[],
  tiers: RegExp[],
  not: ReadonlySet<string> = new Set(),
): Power | undefined =>
  list
    .filter((p) => !not.has(p.id) && score(p, tiers))
    .sort((a, b) => score(b, tiers) - score(a, tiers) || b.w - a.w || cmp(a.id, b.id))[0];

const HOUSE = [
  /(house|home|whole|total|mains)[ _]?(power|consumption|load|usage)/,
  /consumption|\btotal\b|mains|\bmeter\b/,
  /house|home/,
];
const SOLAR = [/solar|photovolt|\bpv\b|_pv_|generation|production/];
const GRID = [/grid|import|mains|utility/];
const BATTERY = [/batter|powerwall/];

const exists = (states: SmartStates, id?: string): id is string => !!id && !isGone(states[id]);

/** The power sensors by job: what the energy sources say first (when the sensor exists), then names. `house` is the whole-home meter. */
export function powerRoles(ctx: SmartContext): {
  house?: string;
  solar?: string;
  grid?: string;
  battery?: string;
} {
  const { states, energy } = ctx;
  const list = powerSensors(states);
  const solar = exists(states, energy?.solar) ? energy.solar : bestPower(list, SOLAR)?.id;
  const grid = exists(states, energy?.grid)
    ? energy.grid
    : bestPower(list, GRID, new Set([solar ?? '']))?.id;
  const battery = exists(states, energy?.battery)
    ? energy.battery
    : bestPower(list, BATTERY, new Set([solar ?? '', grid ?? '']))?.id;
  const house = bestPower(list, HOUSE, new Set([solar ?? '', grid ?? '', battery ?? '']))?.id;
  return {
    ...(house ? { house } : {}),
    ...(solar ? { solar } : {}),
    ...(grid ? { grid } : {}),
    ...(battery ? { battery } : {}),
  };
}

/** A kWh counter that belongs to a power sensor: `sensor.house_power_power` -> `sensor.house_power_energy`. */
function counterOf(states: SmartStates, powerId: string): string | undefined {
  const base = powerId.replace(/_?(current_)?(power|consumption|load)$/, '');
  return usefulSensors(states).find(
    (s) =>
      s.cat === 'energy' && s.id.startsWith(`${base}_`) && !/cost|last_cycle|total_cost/.test(s.id),
  )?.id;
}

/**
 * The energy sources to draw when the owner has not picked any (the energy flow card, docs/mobile.md): the saved ones when they hold a live sensor, else the whole-home
 * power meter as "grid" (a home with one meter takes all it uses from it), its kWh counter for today's totals, and a price input with its currency. `saved` is never
 * changed. Without any power meter the saved sources come back as they are.
 */
export function smartEnergySources(states: SmartStates, saved: EnergySources): EnergySources {
  if (saved.solar || saved.grid || saved.battery || saved.ev) return saved;
  const roles = powerRoles({ states });
  const grid = roles.grid ?? roles.house;
  if (!grid) return saved;
  const price = Object.entries(states)
    .flatMap(([id, st]) =>
      st &&
      !isGone(st) &&
      finite(st.state) !== null &&
      /price|tariff/.test(hayOf(id, st)) &&
      /\/\s*[kM]?Wh$/i.test(st.attributes.unit_of_measurement ?? '')
        ? [{ id, unit: st.attributes.unit_of_measurement ?? '' }]
        : [],
    )
    .sort((a, b) => cmp(a.id, b.id))[0];
  const counter = counterOf(states, grid);
  return {
    ...saved,
    grid,
    ...(counter && !saved.importKwh ? { importKwh: counter } : {}),
    ...(price && !saved.price && saved.fixedPrice === undefined
      ? { price: price.id, currency: price.unit.split('/')[0].trim().slice(0, 8) || saved.currency }
      : {}),
  };
}

// ---- gauge ranges ---------------------------------------------------------------------------------------------------------

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
/** The smallest round number (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten) that is at least `x`. */
export function niceCeil(x: number): number {
  if (!(x > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  return (STEPS.find((s) => s * p >= x * (1 - 1e-9)) ?? 10) * p;
}

const FILL = (
  title: string,
  entities: string[],
  options?: Record<string, MobileOption>,
): SmartFill => ({ title, entities, ...(options ? { options } : {}) });
const some = <T>(...v: (T | undefined)[]): T[] => v.filter((x): x is T => x !== undefined);

function gaugeOf(
  title: string,
  s: Sensor | undefined,
  opts: Record<string, MobileOption>,
): SmartFill | null {
  return s ? FILL(title, [s.id], opts) : null;
}

// ---- roles -----------------------------------------------------------------------------------------------------------------

const ZONES_MID = { zones: 'good-middle', lo: 40, hi: 60 } as const;
const PICK_CAP = 12;
const LOW_BATTERY = 30;

function graphFor(role: SmartRole, ctx: SmartContext, list: Sensor[]): SmartFill | null {
  if (role === 'graph-power') {
    const r = powerRoles(ctx);
    const ids = [...new Set(some(r.house, r.solar, r.grid, r.battery))];
    return ids.length ? FILL('Power', ids, { range: '24h', chart: 'area', smooth: true }) : null;
  }
  if (role === 'graph-devices') {
    // every appliance that reports its own power, the idle ones too (their history is when they ran); one appliance alone is not a breakdown
    const main = new Set(Object.values(powerRoles(ctx)));
    const devs = powerSensors(ctx.states)
      .filter((p) => !main.has(p.id))
      .sort((a, b) => b.w - a.w || cmp(a.id, b.id))
      .slice(0, 5)
      .map((p) => p.id);
    return devs.length > 1
      ? FILL('What is using power', devs, { range: '24h', chart: 'area', stack: true })
      : null;
  }
  if (role === 'graph-climate') {
    const ids = some(
      indoorOf(list, 'temperature'),
      outdoorOf(list, 'temperature'),
      indoorOf(list, 'humidity'),
      outdoorOf(list, 'humidity'),
    ).map((s) => s.id);
    return ids.length
      ? FILL('Temperature and humidity', ids, { range: '24h', chart: 'line', smooth: true })
      : null;
  }
  if (role === 'graph-pressure') {
    const s = outdoorOf(list, 'pressure') ?? ofCat(list, 'pressure')[0];
    return s ? FILL('Air pressure', [s.id], { range: '24h', chart: 'area', smooth: true }) : null;
  }
  const air = [...ofCat(list, 'co2'), ...ofCat(list, 'air')].slice(0, 3).map((s) => s.id);
  return air.length
    ? FILL('Air quality', air, { range: '24h', chart: 'line', smooth: true })
    : null;
}

function gaugeFor(role: SmartRole, ctx: SmartContext, list: Sensor[]): SmartFill | null {
  const topOf = (s: Sensor, floor: number): number =>
    niceCeil(Math.max(floor, ctx.peaks?.[s.id] ?? s.n * 3));
  if (role === 'gauge-power') {
    const s = list.find((x) => x.id === powerRoles(ctx).house);
    return s
      ? gaugeOf('House power', s, {
          min: 0,
          max: topOf(s, s.unit === 'kW' ? 3 : 1500),
          style: 'arc',
          zones: 'good-low',
          lo: 40,
          hi: 75,
        })
      : null;
  }
  if (role === 'gauge-temperature')
    return gaugeOf('Temperature', indoorOf(list, 'temperature'), {
      min: 10,
      max: 35,
      style: 'ring',
      ...ZONES_MID,
    });
  if (role === 'gauge-humidity')
    return gaugeOf('Humidity', indoorOf(list, 'humidity'), {
      min: 0,
      max: 100,
      style: 'ring',
      ...ZONES_MID,
    });
  if (role === 'gauge-air') {
    const s = ofCat(list, 'co2')[0];
    return gaugeOf('Carbon dioxide', s, {
      min: 400,
      max: 2000,
      style: 'arc',
      zones: 'good-low',
      lo: 30,
      hi: 60,
    });
  }
  const soc = ctx.energy?.batterySoc;
  const s = exists(ctx.states, soc)
    ? list.find((x) => x.id === soc)
    : list.find(
        (x) =>
          x.cat === 'battery' &&
          /soc|state[ _]of[ _]charge|home[ _]battery|powerwall|storage/.test(
            `${x.id} ${x.name}`.toLowerCase(),
          ),
      );
  return gaugeOf('Battery', s, {
    min: 0,
    max: 100,
    style: 'ring',
    zones: 'good-high',
    lo: 20,
    hi: 50,
  });
}

function statFor(role: SmartRole, ctx: SmartContext, list: Sensor[]): SmartFill | null {
  const one = (title: string, s?: Sensor): SmartFill | null =>
    s ? FILL(title, [s.id], { delta: true, spark: true }) : null;
  if (role === 'stat-power')
    return one(
      'Using now',
      list.find((x) => x.id === powerRoles(ctx).house),
    );
  if (role === 'stat-cost')
    return (() => {
      const f = one('Energy cost', ofCat(list, 'money')[0]);
      return f && { ...f, options: { delta: false, spark: true } };
    })();
  if (role === 'stat-outdoor') return one('Outside', outdoorOf(list, 'temperature'));
  if (role === 'stat-humidity') return one('Indoor humidity', indoorOf(list, 'humidity'));
  if (role === 'stat-air')
    return one('Air quality', ofCat(list, 'co2')[0] ?? ofCat(list, 'air')[0]);
  const house = powerRoles(ctx).house;
  return one(
    'Energy meter',
    ofCat(list, 'energy').find((x) => (house ? x.id === counterOf(ctx.states, house) : true)),
  );
}

/** What a "doors and windows" card watches: things that open, and the alarms of the house. Motion and occupancy are not here (they flip all day). */
const SECURITY = new Set([
  'door',
  'window',
  'opening',
  'garage_door',
  'lock',
  'smoke',
  'moisture',
  'carbon_monoxide',
  'gas',
  'safety',
]);
const stateRank = (st: SmartState, order: Record<string, number>): number => order[st.state] ?? 9;
const byRank =
  (states: SmartStates, rank: (st: SmartState) => number) =>
  (a: string, b: string): number =>
    rank(states[a] as SmartState) - rank(states[b] as SmartState) ||
    cmp(
      (states[a]?.attributes.friendly_name ?? a).toLowerCase(),
      (states[b]?.attributes.friendly_name ?? b).toLowerCase(),
    ) ||
    cmp(a, b);
const idsOf = (
  states: SmartStates,
  domain: string,
  keep: (id: string, st: SmartState) => boolean = () => true,
): string[] =>
  Object.entries(states)
    .filter(([id, st]) => st && domainOf(id) === domain && !isGone(st) && keep(id, st))
    .map(([id]) => id);

/** Lights that belong to a room: not the display backlight or the status LED of a device. */
const DEVICE_LIGHT = /display|backlight|\bled\b|led[ _]ring|status/;

function listFor(role: SmartRole, ctx: SmartContext, list: Sensor[]): SmartFill | null {
  const { states } = ctx;
  const cap = <T extends SmartFill | null>(f: T): T =>
    f && f.entities ? { ...f, entities: f.entities.slice(0, PICK_CAP) } : f;
  switch (role) {
    case 'sensors-climate': {
      const ids = [...ofCat(list, 'temperature'), ...ofCat(list, 'humidity')]
        .filter((s) => !s.outdoor)
        .slice(0, PICK_CAP)
        .map((s) => s.id);
      return ids.length ? FILL('Rooms', ids, { variant: 'tiles', trend: true }) : null;
    }
    case 'sensors-temperature':
    case 'sensors-humidity': {
      const cat = role === 'sensors-temperature' ? 'temperature' : 'humidity';
      const ids = ofCat(list, cat)
        .filter((s) => !s.outdoor)
        .slice(0, 6)
        .map((s) => s.id);
      return ids.length
        ? FILL(cat === 'temperature' ? 'Temperatures' : 'Humidity', ids, {
            variant: 'rings',
            trend: true,
          })
        : null;
    }
    case 'sensors-all':
    case 'sensors-other': {
      // a few of each kind, so one room's five sensors do not crowd out the rest; "other" leaves out what the room sensors card already shows
      const per: Partial<Record<Cat, number>> = {
        temperature: 5,
        humidity: 5,
        pressure: 1,
        co2: 2,
        air: 2,
        illuminance: 2,
        power: role === 'sensors-all' ? 3 : 2,
      };
      if (role === 'sensors-other') (delete per.temperature, delete per.humidity);
      const used: Partial<Record<Cat, number>> = {};
      // power last, the biggest load first (a plug at 0 W is not what you open this for)
      const power = ofCat(list, 'power').sort(
        (a, b) => b.n * (WATTS[b.unit] ?? 1) - a.n * (WATTS[a.unit] ?? 1) || cmp(a.id, b.id),
      );
      const ids = [...list.filter((s) => s.cat !== 'power'), ...power]
        .filter((s) => {
          if (!s.cat || !(s.cat in per)) return false;
          used[s.cat] = (used[s.cat] ?? 0) + 1;
          return used[s.cat]! <= per[s.cat]!;
        })
        .slice(0, 16)
        .map((s) => s.id);
      return ids.length
        ? FILL(role === 'sensors-all' ? 'Sensors' : 'Also in the home', ids, {
            variant: 'tiles',
            trend: true,
          })
        : null;
    }
    case 'sensors-security': {
      const ids = idsOf(states, 'binary_sensor', (_id, st) =>
        SECURITY.has(st.attributes.device_class ?? ''),
      ).sort(byRank(states, (st) => stateRank(st, { on: 0 })));
      return ids.length
        ? FILL('Doors and windows', ids.slice(0, PICK_CAP), { variant: 'list' })
        : null;
    }
    case 'table': {
      // batteries only when they are running low (a wall of 100% hides the one that is not)
      const ids = list
        .filter((s) => !!s.cat && s.cat !== 'money' && (s.cat !== 'battery' || s.n < LOW_BATTERY))
        .slice(0, 60)
        .map((s) => s.id);
      return ids.length ? FILL('All sensors', ids) : null;
    }
    case 'cameras': {
      const ids = idsOf(states, 'camera').sort(byRank(states, () => 0));
      return ids.length ? FILL('Cameras', ids.slice(0, 6)) : null;
    }
    case 'climate': {
      const ids = idsOf(states, 'climate').sort(byRank(states, () => 0));
      return ids.length ? FILL('Heating', ids.slice(0, 6)) : null;
    }
    case 'covers': {
      const ids = idsOf(states, 'cover').sort(byRank(states, () => 0));
      return ids.length ? FILL('Blinds', ids.slice(0, PICK_CAP)) : null;
    }
    case 'media': {
      const live = idsOf(states, 'media_player', (_id, st) => st.state !== 'off');
      const rank = (st: SmartState) => stateRank(st, { playing: 0, paused: 1, buffering: 1 });
      const busy = live.filter((id) => rank(states[id] as SmartState) < 9);
      // what is playing, else the first couple of players to start one
      const ids = (busy.length ? busy : live)
        .sort(byRank(states, rank))
        .slice(0, busy.length ? 4 : 2);
      return ids.length ? FILL('Now playing', ids, { variant: 'full' }) : null;
    }
    case 'scenes': {
      const ids = idsOf(states, 'scene').sort(byRank(states, () => 0));
      return ids.length ? FILL('Scenes', ids.slice(0, 8)) : null;
    }
    case 'lights': {
      const ids = idsOf(states, 'light', (id, st) => !DEVICE_LIGHT.test(hayOf(id, st))).sort(
        byRank(states, (st) => stateRank(st, { on: 0 })),
      );
      return cap(ids.length ? FILL('Lights', ids) : null);
    }
    case 'quick': {
      // the daily buttons: a few scenes, the lights that are on (or the first ones), a couple of scripts
      const scenes = idsOf(states, 'scene').sort(byRank(states, () => 0));
      const lights = idsOf(states, 'light', (id, st) => !DEVICE_LIGHT.test(hayOf(id, st))).sort(
        byRank(states, (st) => stateRank(st, { on: 0 })),
      );
      const scripts = idsOf(states, 'script').sort(byRank(states, () => 0));
      const ids = [...scenes.slice(0, 3), ...lights.slice(0, 3), ...scripts.slice(0, 2)];
      return ids.length ? FILL('Quick actions', ids) : null;
    }
    default: {
      // shortcuts: the 3D home, the map, then the other dashboards
      const others = (ctx.dashboards ?? []).slice(0, 4).map((d) => `mobile:${d.id}`);
      return { title: 'Go to', roomIds: ['home', 'map', ...others] };
    }
  }
}

/**
 * The entities and options for a role, from the home's states; null when the home has nothing that fits (the template then leaves the card out, and an empty card
 * of that kind shows nothing picked rather than a wrong thing).
 */
export function smartFill(role: SmartRole, ctx: SmartContext): SmartFill | null {
  const list = usefulSensors(ctx.states, ctx.rooms);
  if (role.startsWith('graph-')) return graphFor(role, ctx, list);
  if (role.startsWith('gauge-')) return gaugeFor(role, ctx, list);
  if (role.startsWith('stat-')) return statFor(role, ctx, list);
  return listFor(role, ctx, list);
}

// ---- a card with nothing picked ------------------------------------------------------------------------------------------

const AUTO_ROLES: Partial<Record<MobileCard['kind'], SmartRole[]>> = {
  graph: ['graph-power', 'graph-climate', 'graph-pressure', 'graph-air'],
  gauge: ['gauge-power', 'gauge-temperature', 'gauge-humidity', 'gauge-air'],
  stat: ['stat-power', 'stat-outdoor', 'stat-humidity', 'stat-air'],
  sensors: ['sensors-all'],
};

/**
 * The best pick for a Graph, Gauge, Stat or Sensors card that has no entities and no rooms, so it never draws an empty box; null for any other card, a card that
 * already has picks, or a home with nothing to show. The card's own options win over the pick's (`options` of the result are only the defaults it filled in).
 */
export function autoFill(
  card: Pick<MobileCard, 'kind' | 'entities' | 'roomIds'>,
  ctx: SmartContext,
): SmartFill | null {
  const roles = AUTO_ROLES[card.kind];
  if (!roles || card.entities?.length || card.roomIds?.length) return null;
  for (const r of roles) {
    const f = smartFill(r, ctx);
    if (f) return f;
  }
  return null;
}
