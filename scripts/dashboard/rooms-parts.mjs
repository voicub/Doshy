// Pieces of the Rooms view: the icon of a room, the fan and light buttons, the washing machine pair. Every id comes from `home` (or from the ids of one area).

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
  [/home ?lab|server|garage|basement/, 'mdi:server-outline'],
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
