// Pieces of the Rooms view: the icon of a room, the fan and light buttons, the washing machine pair. Every id comes from `home` (or from the ids of one area).
import { runningIds } from './homelab-data.mjs';

/** Comfort limits shared by the room tiles and the Climate view: a tile turns warm or alert outside them. */
export const TEMP_LIMITS = { warn_above: 24, alert_above: 28, warn_below: 18, alert_below: 16 };
export const HUMIDITY_LIMITS = { warn_above: 60, warn_below: 30 };

const ROOM_ICONS = [
  [/living|lounge|salon/, 'mdi:sofa-outline'],
  [/kitchen|cuisine/, 'mdi:silverware-fork-knife'],
  [/hall|entry|corridor|foyer/, 'mdi:door-open'],
  [/office|study|desk/, 'mdi:desk'],
  [/bed|sleep/, 'mdi:bed-outline'],
  [/bath|toilet|wc|shower/, 'mdi:shower-head'],
  [/patio|balcon|terrace|garden|porch/, 'mdi:flower-outline'],
  [/home ?lab|server/, 'mdi:server-network'],
  [/garage|basement/, 'mdi:server-outline'],
];

/** A room icon picked by keyword over the area's id and name. */
export function roomIcon(area) {
  const text = `${area.id} ${area.name}`.toLowerCase();
  return ROOM_ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? 'mdi:door';
}

/** `{ entity, name }` rows named by the home. */
export const named = (home, ids) => ids.map((entity) => ({ entity, name: home.name(entity) }));

/** A fan: horizontal button whose icon spins and whose state reads Running or Off. */
export function fanButton({ doshy }, home, fan, cols) {
  const rule = (value, element, style) => ({ entity: fan, operator: '=', value, element, style });
  return doshy(
    'button',
    {
      entity: fan,
      name: home.name(fan),
      icon: 'mdi:fan',
      layout: 'horizontal',
      rules: [
        rule('on', 'icon', { animation: 'spin', animation_speed: 0.5 }),
        rule('on', 'state', { text: 'Running' }),
        rule('off', 'state', { text: 'Off' }),
      ],
    },
    { cols, rows: 2 },
  );
}

export const lightButton = ({ doshy }, home, light, cols) =>
  doshy(
    'button',
    { entity: light, name: home.name(light), icon: 'mdi:lightbulb-outline', layout: 'horizontal' },
    { cols, rows: 2 },
  );

/** The washing machine of an area, found by `washing_machine` in its ids: a progress gauge and the state, each only when that sensor exists. */
export function washerCards({ doshy }, home, ids) {
  const own = ids.filter((id) => /washing_machine/.test(id));
  const find = (domain, tail) => own.find((id) => id.startsWith(`${domain}.`) && tail.test(id));
  const progress = find('sensor', /_progress$/);
  const state = find('sensor', /_state$/);
  const program = find('sensor', /_program$/);
  return [
    progress &&
      doshy(
        'gauge',
        { entity: progress, name: 'Washing machine', style: 'radial', min: 0, max: 100 },
        { cols: 6, rows: 3 },
      ),
    state &&
      doshy(
        'stat',
        {
          entity: state,
          name: 'Washing machine',
          layout: 'vertical',
          graph: 'none',
          ...(program ? { secondary: `{{ states('${program}') }}` } : {}),
        },
        { cols: 6, rows: 3 },
      ),
  ];
}

/** `{{ a + b }}` counting how many of these entities are in this state (`+ 0` makes a lone boolean a number). */
const countIn = (ids, state) =>
  `{{ ${ids.map((id) => `is_state('${id}', '${state}')`).join(' + ')} + 0 }}`;

/** The line under a room's name on a tile (the homelab's: "11 of 12 running"): temperature, humidity, lights on, contacts open: a template read from the live states, each part only when the room has it. `sep` joins the parts. */
export function roomSummary(home, area, sep = ' · ') {
  // the homelab's button says how many of its services run (a disk temperature is not the temperature of a room)
  if (home.lab && area.id === home.lab.areaId) {
    const ids = runningIds(home.lab);
    return ids.length ? `${countIn(ids, 'on')} of ${ids.length} running` : '';
  }
  const r = home.room(area);
  return [
    r.temperature && `{{ states('${r.temperature}') | round(1) }}°`,
    r.humidity && `{{ states('${r.humidity}') | round(0) }}%`,
    r.lights.length && `${countIn(r.lights, 'on')} on`,
    r.doors.length && `${countIn(r.doors, 'on')} open`,
  ]
    .filter(Boolean)
    .join(sep);
}

/** One button per room that opens the room's view: the room buttons of the Home and Kiosk views. `show`: a screen query the card is shown under; `compact` joins the readings with a space (a phone's half width tile). */
export const roomButtons = ({ doshy, go }, home, { columns = 2, show, compact = false }) =>
  doshy(
    'quick',
    {
      items: home.areas.map((area) => {
        const state = roomSummary(home, area, compact ? ' ' : ' · ');
        return {
          name: area.name,
          icon: roomIcon(area),
          ...(state ? { state } : {}),
          tap_action: go(area.path),
        };
      }),
      layout: 'grid',
      columns,
    },
    { cols: 12, ...(show ? { show } : {}) },
  );

/**
 * The dehumidifier or humidifier of a room as the thermostat-like ring, with the sensors of the same device (power, energy, temperature, connected) and the room's own humidity
 * sensor as companions; each only when it exists.
 */
export function humidifierCard({ doshy }, home, id, room) {
  const rel = home.related(id);
  const pick = (test) => rel.find(test)?.id;
  const sensor = (cls) => pick((e) => e.domain === 'sensor' && e.device_class === cls);
  const companions = {
    power: sensor('power'),
    energy: sensor('energy'),
    temperature: sensor('temperature'),
    connected: pick((e) => e.domain === 'binary_sensor' && /connected/.test(e.object)),
    plug: pick((e) => e.id === `switch.${id.split('.')[1]}`),
    humidity_sensor: room.humidity,
  };
  const dry = home.entry(id)?.device_class === 'dehumidifier';
  return doshy(
    'humidifier',
    {
      entity: id,
      variant: 'ring',
      name: dry ? 'Dehumidifier' : 'Humidifier',
      ...Object.fromEntries(Object.entries(companions).filter(([, v]) => v)),
    },
    { cols: 12 },
  );
}
