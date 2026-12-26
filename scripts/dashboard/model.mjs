// The home as the dashboard builders see it: entities grouped by domain, role and area, found by what exists. Pure: entries in, a `Home` out. A card is only ever built
// from an id that is in the input, so the dashboard cannot name an entity the home does not have.
import { detectHomelab } from './homelab-data.mjs';
import { inferEntity } from './infer.mjs';

const LIGHT_SWITCH = /light|lamp/;
const FAN_SWITCH = /fan|ventilat|extractor|hood/;
const PROTECTED_SWITCH = /house_power|main_power|mains|breaker|thermostat/;
// switches that are settings of a device, not something to switch on a dashboard (used when no entity registry says so)
const NOISE_SWITCH =
  /do_not_disturb|shuffle|repeat|bluetooth|keyboard|permit_join|clear_fault|timer_ringing|detection|sensing|child_lock|amazon_kids|privacy|overlay|mute|wake_sound|relay|power_outage|led_|auto_off|button_lock|_alarm_/;
const NOT_A_PLAYER = /(^|_)(voice|assist|satellite|this_device|everywhere)(_|$)/;
const HEALTH_SENSOR = /iphone|ipad|body_temp|basal_|laptop/;
// domains whose entities carry a registry category that says nothing about whether they are worth showing
const ANY_CATEGORY = new Set([
  'update',
  'automation',
  'scene',
  'script',
  'person',
  'todo',
  'camera',
  'climate',
  'media_player',
  'weather',
  'alarm_control_panel',
  'humidifier',
  'cover',
  'fan',
  'lock',
  'sun',
]);
const RESOLUTION = /_(high|medium|low)_resolution(_channel)?$/;
const sortById = (a, b) => a.localeCompare(b);

/** Entries from Home Assistant's `/api/ha/states` answer and, when known, the entity registry (`/api/ha/registry`). Values are never read: only id, friendly name, device class, unit, category, platform and device. */
export function entriesFromStates(states, registry = []) {
  const reg = new Map(registry.map((r) => [r.id, r]));
  return states.map((s) => ({
    ...inferEntity(s.entity_id, {
      name: s.attributes?.friendly_name,
      // an entity that is unavailable right now has no class or unit: the name then says what it usually is
      device_class: s.attributes?.device_class || undefined,
      unit: s.attributes?.unit_of_measurement || undefined,
    }),
    category: reg.get(s.entity_id)?.category ?? null,
    hidden: Boolean(reg.get(s.entity_id)?.hidden || reg.get(s.entity_id)?.disabled),
    platform: reg.get(s.entity_id)?.platform ?? null,
    deviceId: reg.get(s.entity_id)?.deviceId ?? null,
  }));
}

/** Entries from a list of ids, or of `{ id, name?, device_class?, unit? }` rows: the rest is guessed from the id (the test fixture and the preview page use this). */
export function entriesFromIds(list) {
  return list.map((row) => ({
    ...(typeof row === 'string' ? inferEntity(row) : inferEntity(row.id, row)),
    category: null,
    hidden: false,
    platform: row.platform ?? null,
    deviceId: row.deviceId ?? null,
  }));
}

/** The paths of the house views: a room never takes one. */
export const RESERVED_PATHS = ['home', 'energy', 'people', 'maintenance', 'kiosk'];

/** The stable path of a room view: its area id with hyphens (`living_room` is `living-room`); `-room` is added to a path a house view has. */
export function viewPath(areaId, reserved) {
  const slug = areaId.replaceAll('_', '-');
  const path = reserved.has(slug) ? `${slug}-room` : slug;
  reserved.add(path);
  return path;
}

const squash = (s) => s.replaceAll('_', '');

/** The area an entity without one probably belongs to: an area whose id starts the object id or is one of its words (`kitchen_motion` is in `kitchen`). */
function areaByName(entry, areas) {
  const words = `_${entry.object}_`;
  return (
    areas.find((a) =>
      [a.id, squash(a.id)].some(
        (k) => words.includes(`_${k}_`) || entry.object.startsWith(`${k}_`),
      ),
    )?.id ?? null
  );
}

// an entry without a platform (no registry) is matched by id for the platforms known to be noisy: nothing is guessed for the others
const PLATFORM_FALLBACK = { ripple_presence: /^(binary_sensor|sensor)\.ripple_/ };

function onHiddenPlatform(entry, platforms) {
  return platforms.some((p) =>
    entry.platform ? entry.platform === p : PLATFORM_FALLBACK[p]?.test(entry.id),
  );
}

/**
 * opts: `areas` `[{ id, name }]` and `entityArea` `{ id: areaId }` (Home Assistant's: an entity's own area, else its device's); `assign` `{ id: areaId }` to place an entity by hand (it wins over
 * everything); `roles` `{ id: 'fan' | 'light' | 'plug' | 'protected' }` for switches; `names` `{ id: name }`; `hide` ids to leave out; `hidePlatforms` entity registry platforms (integration names) to leave out; `energyDashboard` true when Home Assistant's Energy
 * dashboard is set up; `devices` the device registry `[{ id, name, model, viaDeviceId }]` and `homelab` its settings (homelab-data.mjs); `cameras` true to include camera entities (off by default); `mergeAreas` `{ area: intoArea }`; `areaNames` `{ area: name }`; `planRooms` `{ area: name of the room in the Doshy plan }`.
 * Order: `assign` (the owner's word), the area Home Assistant gives the entity (its own, else its device's), then its name (`areaByName`).
 */
export function buildHome(allEntries, opts = {}) {
  // `hidePlatforms` (entity registry platform names) and `hide` (ids) are dropped first, so nothing downstream sees them
  const hidePlatforms = opts.hidePlatforms ?? [];
  const entries = allEntries.filter((e) => !onHiddenPlatform(e, hidePlatforms));
  const keep = (e) => !e.hidden && !(opts.hide ?? []).includes(e.id);
  // the homelab (Proxmox, TrueNAS, network gear...) is found from the device registry; the second copy of every Proxmox device (one per config entry) is left out everywhere
  const lab = opts.devices?.length
    ? detectHomelab(entries.filter(keep), opts.devices, opts.homelab ?? {})
    : null;
  const hidden = new Set([...(opts.hide ?? []), ...(lab?.twins ?? [])]);
  const names = { ...(lab?.names ?? {}), ...(opts.names ?? {}) };
  const everything = entries.filter((e) => !hidden.has(e.id) && !e.hidden);
  const usable = (e) =>
    !hidden.has(e.id) &&
    !e.hidden &&
    (!e.category ||
      ANY_CATEGORY.has(e.domain) ||
      (e.category === 'diagnostic' && e.device_class === 'battery')) &&
    !(e.domain === 'switch' && NOISE_SWITCH.test(e.object));
  const all = entries.filter(usable);
  const byId = new Map(all.map((e) => [e.id, e]));
  const areas = [...(opts.areas ?? [])];
  if (lab && !areas.some((a) => a.id === lab.areaId))
    areas.push({ id: lab.areaId, name: 'Homelab' });
  const merged = (areaId) => (areaId ? (opts.mergeAreas?.[areaId] ?? areaId) : areaId);
  const entityArea = {};
  for (const e of all)
    entityArea[e.id] = merged(
      opts.assign?.[e.id] ??
        opts.entityArea?.[e.id] ??
        (areas.length ? areaByName(e, areas) : null),
    );
  // everything the Homelab view shows is in the Homelab area, whatever area Home Assistant gave it (Proxmox nodes sit in the area of whoever set them up)
  for (const id of lab?.owned ?? []) if (id in entityArea) entityArea[id] = merged(lab.areaId);
  const roles = opts.roles ?? {};
  const list = (domain, test = () => true) =>
    all
      .filter((e) => e.domain === domain && test(e))
      .map((e) => e.id)
      .sort(sortById);
  const sensors = (device_class) =>
    list('sensor', (e) => e.device_class === device_class && !HEALTH_SENSOR.test(e.object));
  const binary = (...classes) => list('binary_sensor', (e) => classes.includes(e.device_class));
  const first = (ids, ...patterns) => {
    for (const p of patterns) {
      const hit = ids.find((id) => p.test(id));
      if (hit) return hit;
    }
    return ids[0] ?? null;
  };

  const role = (id) => {
    const e = byId.get(id);
    if (!e || e.domain !== 'switch') return null;
    if (roles[id]) return roles[id];
    if (e.device_class === 'switch') return 'noise';
    if (PROTECTED_SWITCH.test(e.object)) return 'protected';
    if (FAN_SWITCH.test(e.object) || FAN_SWITCH.test(e.name.toLowerCase())) return 'fan';
    return LIGHT_SWITCH.test(e.object) ? 'light' : 'plug';
  };
  const switches = (r) => list('switch', (e) => role(e.id) === r);

  const lights = [...list('light'), ...switches('light')].sort(sortById);
  const fans = [...list('fan'), ...switches('fan')].sort(sortById);
  const players = list(
    'media_player',
    (e) => !NOT_A_PLAYER.test(e.object) && !/plex_client_service|plex_plex_web/.test(e.object),
  );
  const doors = [...binary('door', 'window', 'opening', 'garage_door')].filter(
    (id) => !/tamper/.test(id),
  );
  // who is where: real occupancy sensors when there are any (camera and wifi motion sensors say less and are many), else every motion sensor
  const occupancy = binary('occupancy', 'presence');
  const motion = binary('motion').filter((id) => !HEALTH_SENSOR.test(id));
  const presence = occupancy.length ? occupancy : motion;
  const powers = sensors('power');
  const housePower = first(
    powers.filter((id) => /^sensor\.(house|home|total|mains)/.test(id)),
    /_power_power$/,
  );
  const temps = sensors('temperature');
  const kindOf = (id) => (/window/.test(id) ? 'window' : 'door');

  const cameraGroups = new Map();
  for (const id of list('camera')) {
    const key = id.replace(RESOLUTION, '');
    const rank = /_medium_/.test(id) ? 0 : /_low_/.test(id) ? 1 : 2;
    const cur = cameraGroups.get(key);
    if (!cur || rank < cur.rank) cameraGroups.set(key, { id, rank });
  }

  const home = {
    has: (id) => byId.has(id),
    entry: (id) => byId.get(id) ?? null,
    name: (id) => names[id] ?? byId.get(id)?.name ?? id,
    names,
    lab,
    list,
    sensors,
    binary,
    role,
    kindOf,
    lights,
    fans,
    plugs: switches('plug'),
    protectedSwitches: switches('protected'),
    climates: list('climate'),
    humidifiers: list('humidifier'),
    covers: list('cover'),
    // cameras are off unless the config asks for them (`cameras: true`): no camera entity reaches any view otherwise
    cameras: opts.cameras ? [...cameraGroups.values()].map((c) => c.id).sort(sortById) : [],
    persons: list('person'),
    players,
    scenes: list('scene'),
    scripts: list('script'),
    automations: list('automation'),
    updates: list('update'),
    calendars: list('calendar'),
    todos: list('todo'),
    locks: list('lock'),
    alarm: list('alarm_control_panel')[0] ?? null,
    weather: list('weather')[0] ?? null,
    sun: byId.has('sun.sun') ? 'sun.sun' : null,
    doors,
    leaks: binary('moisture'),
    presence,
    batteries: sensors('battery'),
    temperatures: temps,
    humidities: sensors('humidity'),
    pressures: sensors('atmospheric_pressure'),
    energyDashboard: Boolean(opts.energyDashboard),
    priceEntity: byId.has('input_number.electricity_price')
      ? 'input_number.electricity_price'
      : null,
    energy: {
      housePower,
      devicePowers: powers.filter((id) => id !== housePower),
      houseEnergy: first(
        sensors('energy').filter((id) => /^sensor\.(house|home|total|mains)/.test(id)),
      ),
      energies: sensors('energy'),
    },
    outsideTemp: temps.find((id) => /outside|outdoor/.test(id)) ?? null,
    outsideHumidity: sensors('humidity').find((id) => /outside|outdoor/.test(id)) ?? null,
    meanTemp: temps.find((id) => /^sensor\.(mean|average|avg|indoor)/.test(id)) ?? null,
    meanHumidity:
      sensors('humidity').find((id) => /^sensor\.(mean|average|avg|indoor)/.test(id)) ?? null,
  };

  const inArea = (areaId, ids) => ids.filter((id) => entityArea[id] === areaId);
  const skip = new Set(opts.skipAreas ?? []);
  const order = opts.areaOrder ?? [];
  const taken = new Set(Object.keys(opts.mergeAreas ?? {}));
  const reserved = new Set(RESERVED_PATHS);
  home.areas = areas
    .filter((a) => !skip.has(a.id) && !taken.has(a.id))
    .map((a) => ({
      ...a,
      name: opts.areaNames?.[a.id] ?? a.name,
      path: viewPath(a.id, reserved),
      planRoom: opts.planRooms?.[a.id] ?? null,
      ids: all
        .filter((e) => entityArea[e.id] === a.id)
        .map((e) => e.id)
        .sort(sortById),
    }))
    .filter((a) => a.ids.length)
    .sort(
      (a, b) =>
        (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99) ||
        a.name.localeCompare(b.name),
    );
  const areaName = new Map(home.areas.map((a) => [a.id, a.name]));
  /** The room an entity is in, as `{ id, name }`, or null when it has none (or its room has no view). */
  home.roomOf = (id) =>
    areaName.has(entityArea[id])
      ? { id: entityArea[id], name: areaName.get(entityArea[id]) }
      : null;
  /** The entities of the same device as `id` that Home Assistant names after it (`sensor.office_dehumidifier_power` for `humidifier.office_dehumidifier`), diagnostics included. */
  home.related = (id) => {
    const prefix = `${id.split('.')[1]}_`;
    return everything.filter(
      (e) => e.object.startsWith(prefix) || e.id === `switch.${prefix.slice(0, -1)}`,
    );
  };
  /** What one area holds, by kind (every list may be empty). */
  home.room = (area) => {
    const here = (ids) => inArea(area.id, ids);
    return {
      lights: here(lights),
      fans: here(fans),
      plugs: here(home.plugs),
      climates: here(home.climates),
      humidifiers: here(home.humidifiers),
      covers: here(home.covers),
      scenes: here(home.scenes),
      scripts: here(home.scripts),
      automations: here(home.automations),
      updates: here(home.updates),
      batteries: here(home.batteries),
      players: here(players),
      cameras: here(home.cameras),
      doors: here(doors),
      leaks: here(home.leaks),
      vibration: here(binary('vibration')),
      motion: here([...occupancy, ...motion]),
      alarm: here(home.alarm ? [home.alarm] : [])[0] ?? null,
      presence: first(here([...occupancy, ...motion]), /occupancy|presence/),
      power: here(powers),
      energy: here(sensors('energy')),
      temperature: first(here(temps), /_climate_temperature$/),
      humidity: first(here(sensors('humidity')), /_climate_humidity$/),
      pressure: first(here(home.pressures), /_climate_pressure$/),
      co2: first(here(sensors('carbon_dioxide'))),
      illuminance: first(here(sensors('illuminance'))),
    };
  };
  return home;
}
