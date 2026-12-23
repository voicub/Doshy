// The Home view: the whole house. A greeting, the weather, the house in 3D, one button per room (each opens that room's view), the alarm, scenes and quick actions, the power of the
// house, what needs attention, the people. One idea per section; a phone gets the compact version of what a desktop gets in full.
import { SCREEN, badge, rows, switchIcon, top } from './cards.mjs';
import { shortName } from './names.mjs';
import { roomButtons } from './rooms-parts.mjs';

/** A row with the display name from the config when it has one. */
const named = (home, row) =>
  home.names[row.entity] ? { ...row, name: home.names[row.entity] } : row;

/** One light per room first (in room order), then the rest: a short list that still spans the home. */
export function spreadLights(home) {
  const firsts = home.areas.flatMap((area) => home.room(area).lights.slice(0, 1));
  return [...new Set([...firsts, ...home.lights])];
}

/** The six most useful actions: a light per room, the fan, and one that turns every light off (an explicit list, never a wildcard). */
export function quickItems(home) {
  const items = [
    ...top(spreadLights(home), 4).map((entity) =>
      named(home, { entity, ...(switchIcon(entity) ? { icon: switchIcon(entity) } : {}) }),
    ),
    ...top(home.fans, 1).map((entity) => named(home, { entity, icon: 'mdi:fan' })),
  ];
  if (home.lights.length > 1 && items.length < 6)
    items.push({
      name: 'All lights off',
      icon: 'mdi:lightbulb-group-off-outline',
      tap_action: {
        action: 'perform-action',
        perform_action: 'homeassistant.turn_off',
        target: { entity_id: home.lights },
      },
    });
  return items.slice(0, 6);
}

function badges(home) {
  return [
    ...home.persons.map((entity) => badge(entity, { show_icon: false, show_entity_picture: true })),
    ...(home.weather ? [badge(home.weather)] : []),
    ...(home.alarm ? [badge(home.alarm)] : []),
    ...top(home.leaks, 2).map((entity) => badge(entity)),
  ];
}

function today(home, { doshy, ha, section }) {
  const hero = doshy(
    'hero',
    {
      subtitle:
        '{{ people_home }} of {{ people_total }} at home, {{ lights_on }} lights on, {{ doors_open }} open',
      ...(home.persons.length ? { people_entities: home.persons } : {}),
      light_entities: home.lights,
      ...(home.doors.length ? { door_entities: home.doors } : {}),
      ...(home.alarm ? { alarm_entity: home.alarm } : {}),
      ...(home.meanTemp ? { temperature_entity: home.meanTemp } : {}),
      chips: ['people', 'lights', 'doors', ...(home.alarm ? ['alarm'] : []), 'temperature'],
    },
    { cols: 12 },
  );
  return section(
    'Today',
    'mdi:weather-partly-cloudy',
    [
      hero,
      home.weather &&
        ha(
          'weather-forecast',
          { entity: home.weather, show_current: true, show_forecast: true, forecast_type: 'daily' },
          { cols: 12, rows: 5, show: SCREEN.notPhone },
        ),
      home.weather &&
        ha(
          'weather-forecast',
          { entity: home.weather, show_current: true, show_forecast: false },
          { cols: 12, show: SCREEN.phone },
        ),
    ],
    { span: 2 },
  );
}

function rooms(home, c) {
  if (!home.areas.length) return null;
  // two columns of buttons everywhere; on a phone the half width tile joins the readings with a space (a button holds the name, temperature, humidity, lights on and doors open)
  return c.section(
    'Rooms',
    'mdi:floor-plan',
    [
      roomButtons(c, home, { columns: 2, show: SCREEN.notPhone }),
      roomButtons(c, home, { columns: 2, compact: true, show: SCREEN.phone }),
    ],
    { span: 2 },
  );
}

function scenes(home, { doshy, ha, section }) {
  const cards = [
    home.alarm &&
      ha(
        'alarm-panel',
        { entity: home.alarm, states: ['arm_home', 'arm_away', 'arm_night'] },
        { cols: 12 },
      ),
    home.scenes.length
      ? doshy(
          'scenes',
          { entities: rows(top(home.scenes, 8)), layout: 'carousel', sort: 'recent' },
          { cols: 12 },
        )
      : null,
    doshy('quick', { items: quickItems(home), layout: 'grid', columns: 2 }, { cols: 12 }),
  ];
  return section('Alarm, scenes and quick actions', 'mdi:palette-swatch-outline', cards);
}

/** Cameras that no room holds (the street, the garden): a still picture each, live view only on a tap. Cameras of a room are on that room's view. */
function cameras(home, { ha, section }) {
  const loose = home.cameras.filter((id) => !home.roomOf(id));
  if (!loose.length) return null;
  return section(
    'Cameras',
    'mdi:cctv',
    loose.map((entity) =>
      ha(
        'picture-entity',
        {
          entity,
          camera_view: 'auto',
          show_state: false,
          show_name: true,
          tap_action: { action: 'more-info' },
        },
        { cols: 12 },
      ),
    ),
    { span: loose.length > 1 ? 2 : 1 },
  );
}

function energy(home, { doshy, section }) {
  const power = home.energy.housePower;
  if (!power) return null;
  return section('Energy now', 'mdi:lightning-bolt-outline', [
    doshy(
      'power-now',
      { entity: power, name: 'House', sparkline: 'area', minutes: 60 },
      { cols: 12, show: SCREEN.notPhone },
    ),
    doshy(
      'stat',
      { entity: power, name: 'House power', layout: 'horizontal', graph: 'area', period: 'hour' },
      { cols: 12, show: SCREEN.phone },
    ),
    doshy(
      'energy-flow',
      {
        layout: 'diagram',
        home: { entity: power },
        devices: top(home.energy.devicePowers, 3).map((entity) => ({
          entity,
          name: shortName(home.name(entity)),
        })),
        consumers_in_home: false,
        show_stats: false,
      },
      { cols: 12, rows: 6, show: SCREEN.desktop },
    ),
  ]);
}

function attention(home, { doshy, section }) {
  return section('Needs attention', 'mdi:bell-outline', [
    doshy(
      'ticker',
      {
        entities: [...home.doors, ...home.leaks, ...home.batteries, ...home.persons],
        alerts: [
          ...home.leaks.map((entity) => ({
            entity,
            value: 'on',
            message: 'Water detected: {{ name }}',
            severity: 'critical',
          })),
          ...(home.alarm
            ? [
                {
                  entity: home.alarm,
                  value: 'triggered',
                  message: 'The alarm was triggered',
                  severity: 'critical',
                },
              ]
            : []),
        ],
        mode: 'list',
        sort: 'severity',
      },
      { cols: 12 },
    ),
  ]);
}

export function homeView(home, c) {
  const { doshy, section, view3d } = c;
  const sections = [
    today(home, c),
    c.opts.cards3d
      ? section('Your home in 3D', 'mdi:cube-outline', [view3d('3d')], { span: 2 })
      : null,
    rooms(home, c),
    scenes(home, c),
    energy(home, c),
    attention(home, c),
    cameras(home, c),
    home.persons.length
      ? section(
          'People',
          'mdi:account-multiple-outline',
          [
            doshy(
              'people',
              { entities: home.persons, layout: 'row' },
              { cols: 12, show: SCREEN.notPhone },
            ),
          ],
          { where: { show: SCREEN.notPhone } },
        )
      : null,
  ].filter(Boolean);
  return {
    title: 'Home',
    path: 'home',
    icon: 'mdi:home-variant-outline',
    type: 'sections',
    max_columns: 4,
    dense_section_placement: true,
    badges: badges(home),
    sections,
  };
}
