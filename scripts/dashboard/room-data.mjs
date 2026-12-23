// The data half of a room page: the readings of the room and their history, the power of its devices, its doors, motion and leaks and cameras, its batteries and updates. Every section
// exists only when the room has something for it; a phone gets tiles with sparklines where a desktop gets charts and timelines (screen conditions).
import { SCREEN, rows } from './cards.mjs';
import { deviceName } from './names.mjs';
import { HUMIDITY_LIMITS, TEMP_LIMITS } from './rooms-parts.mjs';

const CO2_LIMITS = { warn_above: 1000, alert_above: 1500 };
const LOW_BATTERY = 30;
const MAX_UPDATES = 20;

/** `{ entity, name, ...limits, sparkline }` rows of the readings a room has. */
const readings = (r) =>
  [
    r.temperature && { entity: r.temperature, name: 'Temperature', ...TEMP_LIMITS },
    r.humidity && { entity: r.humidity, name: 'Humidity', ...HUMIDITY_LIMITS },
    r.co2 && { entity: r.co2, name: 'CO2', ...CO2_LIMITS },
    r.illuminance && { entity: r.illuminance, name: 'Light level' },
    r.pressure && { entity: r.pressure, name: 'Pressure' },
  ]
    .filter(Boolean)
    .map((row) => ({ ...row, sparkline: true }));

function climate(home, { doshy, section }, r) {
  const tiles = readings(r);
  if (!tiles.length) return null;
  const series = [
    r.temperature && { entity: r.temperature, name: 'Temperature' },
    r.humidity && { entity: r.humidity, name: 'Humidity', axis: 'right' },
  ].filter(Boolean);
  return section('Climate', 'mdi:home-thermometer-outline', [
    doshy('sensors', { entities: tiles, layout: 'tiles', columns: 0 }, { cols: 12 }),
    doshy(
      'chart',
      { name: 'Today', series, chart_type: 'spline', period: 'day', show_legend: true },
      { cols: 12, rows: 5, show: SCREEN.notPhone },
    ),
  ]);
}

function power(home, { doshy, section }, r) {
  const devices = [...r.power, ...r.energy];
  if (!devices.length) return null;
  return section('Power', 'mdi:flash-outline', [
    doshy(
      'sensors',
      {
        entities: devices.map((entity) => ({
          entity,
          name: deviceName(home.name(entity)),
          sparkline: true,
        })),
        layout: 'tiles',
        columns: 0,
      },
      { cols: 12 },
    ),
    r.power.length &&
      doshy(
        'chart',
        {
          name: 'Power today',
          series: r.power.map((entity) => ({ entity, name: deviceName(home.name(entity)) })),
          chart_type: 'area',
          period: 'day',
          show_legend: true,
        },
        { cols: 12, rows: 5, show: SCREEN.notPhone },
      ),
  ]);
}

function safety(home, { doshy, ha, section }, r) {
  const watched = [...r.doors, ...r.motion, ...r.vibration];
  if (!watched.length && !r.leaks.length && !r.cameras.length) return null;
  return section(
    'Doors, motion and leaks',
    'mdi:door-open',
    [
      watched.length &&
        ha('glance', { entities: watched, show_state: true, columns: 3 }, { cols: 12 }),
      watched.length &&
        doshy(
          'timeline',
          { entities: rows(watched), period: 'day' },
          { cols: 12, show: SCREEN.notPhone },
        ),
      ...r.leaks.map((entity) => ha('tile', { entity }, { cols: 6 })),
      ...r.cameras.map((entity) =>
        ha(
          'picture-entity',
          {
            entity,
            camera_view: 'auto',
            show_state: false,
            show_name: true,
            // a camera stays still until it is tapped: its live view opens then, never on its own
            tap_action: { action: 'more-info' },
          },
          { cols: 12 },
        ),
      ),
    ],
    { span: r.cameras.length ? 2 : 1 },
  );
}

function upkeep(home, { doshy, ha, section }, r) {
  if (!r.batteries.length && !r.updates.length) return null;
  return section('Batteries and updates', 'mdi:battery-heart-variant', [
    r.batteries.length &&
      doshy(
        'bar',
        {
          entities: rows(r.batteries),
          mode: 'ranking',
          sort: 'asc',
          max: 100,
          unit: '%',
        },
        { cols: 12 },
      ),
    r.batteries.length &&
      ha(
        'entity-filter',
        {
          entities: r.batteries,
          state_filter: [{ operator: '<', value: LOW_BATTERY }],
          card: { type: 'entities', title: 'Low batteries' },
          show_empty: false,
        },
        { cols: 12 },
      ),
    r.updates.length &&
      ha(
        'entity-filter',
        {
          entities: r.updates.slice(0, MAX_UPDATES),
          state_filter: ['on'],
          card: { type: 'entities', title: 'Updates available' },
          show_empty: false,
        },
        { cols: 12 },
      ),
  ]);
}

/** The data sections of a room (the ones it has), in the order they are read: what it feels like, what it uses, what it watches, what needs care. */
export const roomDataSections = (home, c, area, r) => [
  climate(home, c, r),
  power(home, c, r),
  safety(home, c, r),
  upkeep(home, c, r),
];
