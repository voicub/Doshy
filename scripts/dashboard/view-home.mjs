// The Home view: greeting, weather, scenes and six quick actions, the thermostat, power now, the lights, alerts. One idea per section; a phone gets the compact version
// of what a desktop gets in full (the flow diagram and the full weather swap for a stat and a compact weather under 600 px).
import { SCREEN, rows, switchIcon, top } from './cards.mjs';

const BADGE = { type: 'entity', show_name: false, show_state: true, show_icon: true };

/** "Washing Machine Current Power" becomes "Washing Machine": a node label has room for about 16 characters, so whole words are kept while they fit. */
export function shortName(name) {
  const words = name.replace(/\s+(current\s+)?(power|energy)$/i, '').split(/\s+/);
  let out = words[0];
  for (const w of words.slice(1)) if (`${out} ${w}`.length <= 16) out += ` ${w}`;
  return out;
}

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
    ...home.persons.map((entity) => ({
      ...BADGE,
      entity,
      show_icon: false,
      show_entity_picture: true,
    })),
    ...(home.weather ? [{ ...BADGE, entity: home.weather }] : []),
    ...(home.alarm ? [{ ...BADGE, entity: home.alarm }] : []),
    ...top(home.leaks, 2).map((entity) => ({ ...BADGE, entity })),
  ];
}

export function homeView(home, c) {
  const { doshy, ha, section } = c;
  const power = home.energy.housePower;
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
    { cols: 12, rows: 3 },
  );
  const sections = [
    section(
      'Today',
      'mdi:weather-partly-cloudy',
      [
        hero,
        home.weather &&
          ha(
            'weather-forecast',
            {
              entity: home.weather,
              show_current: true,
              show_forecast: true,
              forecast_type: 'daily',
            },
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
    ),
    c.opts.with3d
      ? section(
          'Your home in 3D',
          'mdi:cube-outline',
          [
            // the iframe card: shows Doshy itself, so it needs the Doshy add-on (reached through Home Assistant, https works) or a Doshy address the browser can open (docs/lovelace-card.md)
            c.ha(
              'custom:doshy-card',
              { view: '3d', height: 360, interactive: false },
              { cols: 12, show: SCREEN.notPhone },
            ),
          ],
          { span: 2, where: { show: SCREEN.notPhone } },
        )
      : null,
    section('Scenes and quick actions', 'mdi:palette-swatch-outline', [
      home.scenes.length
        ? doshy(
            'scenes',
            { entities: rows(top(home.scenes, 8)), layout: 'carousel', sort: 'recent' },
            { cols: 12 },
          )
        : null,
      doshy('quick', { items: quickItems(home), layout: 'grid', columns: 2 }, { cols: 12 }),
    ]),
    home.climates.length
      ? section('Climate', 'mdi:thermostat', [
          doshy(
            'climate',
            {
              entity: home.climates[0],
              ...(home.humidifiers[0] ? { humidifier: home.humidifiers[0] } : {}),
              dial_size: 240,
            },
            { cols: 12, rows: 7 },
          ),
          home.meanTemp &&
            doshy(
              'stat',
              {
                entity: home.meanTemp,
                name: 'Indoors',
                layout: 'horizontal',
                graph: 'area',
                period: 'day',
              },
              { cols: 12 },
            ),
        ])
      : null,
    power
      ? section('Energy now', 'mdi:lightning-bolt-outline', [
          doshy(
            'power-now',
            { entity: power, name: 'House', sparkline: 'area', minutes: 60 },
            { cols: 12, show: SCREEN.notPhone },
          ),
          doshy(
            'stat',
            {
              entity: power,
              name: 'House power',
              layout: 'horizontal',
              graph: 'area',
              period: 'hour',
            },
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
        ])
      : null,
    home.lights.length
      ? section('Lights', 'mdi:lightbulb-group-outline', [
          doshy(
            'lights',
            {
              entities: rows(home.lights, home.names),
              layout: 'orbs',
              sort: 'on_first',
              orb_size: 56,
            },
            { cols: 12 },
          ),
        ])
      : null,
    section('Needs attention', 'mdi:bell-outline', [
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
    ]),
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
          {
            where: { show: SCREEN.notPhone },
          },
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
