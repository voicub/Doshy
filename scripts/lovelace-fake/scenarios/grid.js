const H = 'custom:doshy-heatmap';
const E = 'sensor.pattern_energy';
const P = 'sensor.pattern_power';

export const scenarios = {
  'heat-calendar': {
    cards: [
      {
        cols: 12,
        config: { type: H, entity: E, name: 'Energy per day', icon: 'mdi:lightning-bolt' },
      },
      {
        cols: 12,
        config: { type: H, entity: E, name: 'Energy, last year', range: 'year', levels: 5 },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: E,
          name: 'Ten weeks, Sunday first',
          range: 'weeks',
          count: 10,
          week_start: 'sunday',
          cell_shape: 'round',
          cell_gap: 4,
          look: { preset: 'cyber-neon' },
        },
      },
    ],
  },
  'heat-hours': {
    cards: [
      {
        cols: 12,
        config: { type: H, entity: P, mode: 'hours', days: 28, name: 'Power by hour and weekday' },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: P,
          mode: 'hours',
          days: 56,
          source: 'history',
          curve: 'sqrt',
          color_high: '#ff7a45',
          name: 'Same, from history',
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'heat-month': {
    cards: [
      { cols: 12, config: { type: H, entity: E, mode: 'month', count: 6, name: 'Month by day' } },
      {
        cols: 12,
        config: {
          type: H,
          entity: P,
          mode: 'month',
          count: 12,
          aggregate: 'max',
          source: 'history',
          scale: 'sequential',
          levels: 5,
          name: 'Peak per day, 12 months',
        },
      },
    ],
  },
  'heat-scales': {
    cards: [
      {
        cols: 12,
        config: {
          type: H,
          entity: P,
          scale: 'diverging',
          midpoint: 600,
          statistic: 'mean',
          name: 'Diverging around 600 W',
          count: 5,
        },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: E,
          name: 'Threshold steps',
          count: 5,
          scale: 'steps',
          steps: [
            { from: 0, color: '#2a9d8f', label: 'low' },
            { from: 25, color: '#e9c46a', label: 'ok' },
            { from: 35, color: '#f4a261', label: 'high' },
            { from: 45, color: '#e63946', label: 'peak' },
          ],
        },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: E,
          name: 'Fixed 0 to 60, 5 levels',
          count: 5,
          min: 0,
          max: 60,
          levels: 5,
          color_high: '#7bd88f',
        },
      },
    ],
  },
  'heat-edge': {
    cards: [
      {
        cols: 12,
        config: { type: H, entity: 'sensor.nodata_demo', name: 'No data at all', count: 4 },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: 'sensor.unavailable_demo',
          source: 'history',
          name: 'Unavailable sensor',
          count: 4,
        },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: 'binary_sensor.front_door',
          source: 'history',
          count_state: 'on',
          mode: 'calendar',
          range: 'weeks',
          count: 8,
          name: 'Door opened per day',
          levels: 5,
        },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: P,
          name: 'Tap a cell for an action',
          count: 3,
          elements: { cell: { tap_action: { action: 'more-info' } } },
        },
      },
    ],
  },
  'heat-small': {
    cards: [
      {
        cols: 6,
        rows: 3,
        config: { type: H, entity: E, range: 'weeks', count: 12, name: 'Compact' },
      },
      { cols: 6, rows: 3, config: { type: H, entity: P, mode: 'hours', name: 'Compact hours' } },
    ],
  },
};

const T = 'custom:doshy-timeline';
const HOME = [
  'binary_sensor.front_door',
  'person.anna',
  'person.mark',
  'climate.living_room',
  'binary_sensor.hall_motion',
  'light.kitchen',
  'media_player.living_room',
];

Object.assign(scenarios, {
  'tl-day': {
    cards: [
      { cols: 12, config: { type: T, entities: HOME, name: 'Home today' } },
      {
        cols: 12,
        config: {
          type: T,
          entities: HOME.slice(0, 4),
          period: '6h',
          show_state: true,
          name: 'Last 6 hours',
          look: { preset: 'cyber-neon' },
        },
      },
    ],
  },
  'tl-week': {
    cards: [
      {
        cols: 12,
        config: {
          type: T,
          entities: ['binary_sensor.front_door', 'person.anna', 'person.mark', 'light.kitchen'],
          period: 'week',
          merge_below: 180,
          name: 'Week, blips under 3 min merged',
        },
      },
      {
        cols: 12,
        config: {
          type: T,
          entities: ['binary_sensor.front_door', 'cover.garage'],
          period: 'hour',
          name: 'Last hour',
        },
      },
    ],
  },
  'tl-custom': {
    cards: [
      {
        cols: 12,
        config: {
          type: T,
          name: 'Custom colours and names',
          label_position: 'left',
          lane_height: 36,
          lane_gap: 10,
          rounded_segments: false,
          state_colors: { on: '#ff9d3d', playing: '#c78bff', not_home: '#4aa8ff' },
          state_labels: { not_home: 'Away', off: 'Idle' },
          entities: [
            {
              entity: 'binary_sensor.front_door',
              name: 'Entrance',
              icon: 'mdi:door',
              state_colors: { on: '#ff5555', off: '#2a9d8f' },
              state_labels: { on: 'Open', off: 'Closed' },
            },
            'person.mark',
            { entity: 'light.kitchen', name: 'Kitchen light' },
            'media_player.living_room',
          ],
          elements: {
            segment: { glow: 20 },
            now: { color: '#ff5555', dash: '4 3' },
            lane: { background: 'rgba(255,255,255,0.04)' },
          },
        },
      },
    ],
  },
  'tl-edge': {
    cards: [
      {
        cols: 12,
        config: {
          type: T,
          entities: [
            'binary_sensor.single_demo',
            'binary_sensor.offline_demo',
            'sensor.nodata_demo',
          ],
          name: 'Single state, offline, no history',
        },
      },
      {
        cols: 12,
        config: {
          type: T,
          entities: ['sensor.living_temperature', 'binary_sensor.front_door'],
          period: 'week',
          name: 'Thousands of changes (capped)',
        },
      },
      {
        cols: 12,
        config: {
          type: T,
          entities: ['binary_sensor.front_door', 'binary_sensor.single_demo'],
          zoom: false,
          show_legend: false,
          name: 'No zoom, no legend',
          elements: { lane: { tap_action: { action: 'none' } } },
        },
      },
    ],
  },
  'tl-small': {
    cards: [
      { cols: 6, rows: 3, config: { type: T, entities: HOME.slice(0, 3), name: 'Compact' } },
      {
        cols: 6,
        rows: 3,
        config: { type: T, entities: HOME.slice(0, 2), period: '6h', name: 'Compact 6h' },
      },
    ],
  },
});
