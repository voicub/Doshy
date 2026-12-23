// Scenarios of doshy-humidifier on the fake Lovelace page: synthetic entities from humidifier-family.js.
const card = (config, cols = 6) => ({
  cols,
  config: { type: 'custom:doshy-humidifier', ...config },
});
const OFFICE = {
  entity: 'humidifier.dehum_drying',
  name: 'Dehumidifier',
  humidity_sensor: 'sensor.office_room_humidity',
  power: 'sensor.dehum_power',
  energy: 'sensor.dehum_energy',
  temperature: 'sensor.dehum_temperature',
  connected: 'binary_sensor.dehum_connected',
  plug: 'switch.plug_dehumidifier',
};

export const scenarios = {
  'humidifier-ring': {
    cards: [
      card({ entity: 'humidifier.dehum_drying', name: 'Drying' }),
      card({ entity: 'humidifier.dehum_idle', name: 'Idle' }),
    ],
  },
  'humidifier-office': {
    cards: [
      card(OFFICE, 12),
      card(
        {
          ...OFFICE,
          entity: 'humidifier.dehum_idle',
          name: 'Same, idle',
          tank_full: 'binary_sensor.dehum_tank_full',
        },
        6,
      ),
    ],
  },
  'humidifier-states': {
    cards: [
      card({ entity: 'humidifier.dehum_off', name: 'Off' }),
      card({ entity: 'humidifier.dehum_gone', name: 'Unavailable' }),
      card({ entity: 'humidifier.wet_on', name: 'Humidifying', comfort: [35, 55] }),
      card({ entity: 'humidifier.dehum_nomodes', name: 'Too humid, no modes' }),
      card({ entity: 'humidifier.wet_narrow', name: 'Narrow range' }),
      card({ entity: 'humidifier.missing_one', name: 'Not found' }),
    ],
  },
  'humidifier-compact': {
    cards: [
      card({ entity: 'humidifier.dehum_drying', variant: 'compact', name: 'Office' }, 12),
      card(
        {
          entity: 'humidifier.dehum_off',
          variant: 'compact',
          name: 'Cellar dehumidifier, long name to see it cut',
        },
        12,
      ),
      card({ entity: 'humidifier.dehum_gone', variant: 'compact' }, 12),
      card(
        {
          entity: 'switch.plug_dehumidifier',
          variant: 'compact',
          humidity_sensor: 'sensor.office_room_humidity',
        },
        12,
      ),
      card({ entity: 'humidifier.wet_on', variant: 'compact', show_steps: false }, 6),
      card({ entity: 'humidifier.dehum_idle', variant: 'compact', show_power: false }, 6),
    ],
  },
  'humidifier-stat': {
    cards: [
      card({
        entity: 'humidifier.dehum_drying',
        variant: 'stat',
        humidity_sensor: 'sensor.office_room_humidity',
        power: 'sensor.dehum_power',
        tank_full: 'binary_sensor.dehum_tank_full',
      }),
      card({ entity: 'humidifier.dehum_idle', variant: 'stat', name: 'Live trail only' }),
      card({ entity: 'humidifier.wet_on', variant: 'stat' }),
      card({ entity: 'humidifier.dehum_off', variant: 'stat', comfort: [45, 55] }),
    ],
  },
  'humidifier-tiles': {
    cards: [
      card({ ...OFFICE, variant: 'tiles' }, 12),
      card(
        {
          entity: 'humidifier.dehum_idle',
          variant: 'tiles',
          tank_full: 'binary_sensor.dehum_tank_full',
          fan: 'switch.dehum_fan',
        },
        6,
      ),
      card({ entity: 'humidifier.dehum_gone', variant: 'tiles' }, 6),
    ],
  },
  'humidifier-switch': {
    cards: [
      card({
        entity: 'switch.plug_dehumidifier',
        name: 'Plug only',
        humidity_sensor: 'sensor.office_room_humidity',
        power: 'sensor.dehum_power',
      }),
      card({
        entity: 'switch.plug_dehumidifier',
        variant: 'tiles',
        humidity_sensor: 'sensor.office_room_humidity',
        power: 'sensor.dehum_power',
      }),
    ],
  },
  'humidifier-fine': {
    cards: [
      card(
        {
          ...OFFICE,
          name: 'Fine tuned',
          dial_size: 300,
          step: 1,
          min: 35,
          max: 70,
          comfort: [45, 55],
          elements: {
            progress: { width: 18, glow: 60 },
            handle: { color: '#ffffff', width: 7 },
            band: { color: '#ffd166', width: 5 },
            target: { color: '#ffd166', font_size: 56 },
            dial: { color: 'rgba(255,255,255,.08)' },
            step: { background: 'rgba(255,255,255,.14)' },
            chip: { color: '#ffd166' },
            mode: { background: 'rgba(255,255,255,.1)' },
          },
          rules: [
            {
              entity: 'humidifier.dehum_drying',
              attribute: 'action',
              operator: '=',
              value: 'drying',
              element: 'status',
              style: { color: '#6fd6c4' },
            },
          ],
          look: { preset: 'candy-pop' },
        },
        12,
      ),
    ],
  },
  'humidifier-eco': {
    cards: [card({ ...OFFICE, name: 'Eco', performance: 'eco' }, 12)],
  },
  'humidifier-wide': {
    cards: [
      {
        cols: 12,
        rows: 5,
        config: {
          type: 'custom:doshy-humidifier',
          entity: 'humidifier.dehum_drying',
          name: 'Wide and short',
          dial_size: 220,
        },
      },
    ],
  },
  'humidifier-looks': {
    cards: [
      card({ entity: 'humidifier.dehum_drying', look: { preset: 'cyber-neon' } }),
      card({ entity: 'humidifier.wet_on', look: { preset: 'paper-light' }, variant: 'stat' }),
    ],
  },
};
