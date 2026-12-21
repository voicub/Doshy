// Scenarios of doshy-health (SYNTHETIC people and values from health-family.js): every variant, several people, hidden values, nothing found, sensors that are unavailable, a manual
// sensor mapping and a restyled card. ?s=<name>&w=390&dark=1
const health = (config, cols = 12) => ({
  cols,
  config: { type: 'custom:doshy-health', ...config },
});
const ALL = ['person.ioana', 'person.radu', 'person.mara', 'person.vlad', 'person.tom'];

export const scenarios = {
  'health-rings': {
    cards: [health({ entity: 'person.ioana' }), health({ entity: 'person.radu' })],
  },
  'health-summary': {
    cards: [
      health({ entity: 'person.ioana', variant: 'summary' }),
      health({
        entity: 'person.ioana',
        variant: 'summary',
        metrics: ['heart_rate', 'resting_heart_rate', 'hrv', 'spo2', 'weight', 'respiratory_rate'],
      }),
      health({ entity: 'person.radu', variant: 'summary', units: 'imperial' }),
    ],
  },
  'health-sleep': {
    cards: [
      health({ entity: 'person.ioana', variant: 'sleep' }),
      health({ entity: 'person.ioana', variant: 'sleep', period: 'month' }),
      health({ entity: 'person.radu', variant: 'sleep' }),
    ],
  },
  'health-trend': {
    cards: [
      health({ entity: 'person.ioana', variant: 'trend' }),
      health({
        entity: 'person.ioana',
        variant: 'trend',
        period: 'month',
        metrics: ['steps', 'resting_heart_rate', 'hrv'],
        goals: [{ metric: 'steps', value: 9000 }],
      }),
    ],
  },
  'health-compact': {
    cards: [
      health({ entity: 'person.ioana', variant: 'compact' }),
      health({ entities: ALL, variant: 'compact', layout: 'stack' }),
    ],
  },
  'health-people': {
    cards: [
      health({ entities: ALL }),
      health({ entities: ['person.ioana', 'person.radu'], variant: 'summary', layout: 'stack' }),
    ],
  },
  'health-hidden': {
    cards: [
      health({ entities: ['person.ioana', 'person.radu'], hide_values: true }),
      health({ entity: 'person.ioana', variant: 'summary', hide_values: true }),
      health({ entity: 'person.ioana', variant: 'sleep', hide_values: true }),
      health({ entity: 'person.ioana', variant: 'trend', hide_values: true }),
      health({ entity: 'person.ioana', variant: 'compact', hide_values: true }),
    ],
  },
  'health-empty': {
    cards: [
      health({ entity: 'person.tom' }),
      health({ entity: 'person.mara' }),
      health({ entity: 'person.tom', variant: 'sleep' }),
      health({ entity: 'person.radu', variant: 'sleep' }),
    ],
  },
  'health-manual': {
    cards: [
      health({ entity: 'person.vlad', variant: 'summary' }),
      health({
        entity: 'person.vlad',
        variant: 'summary',
        metrics: ['weight', 'resting_heart_rate', 'sleep_score'],
        overrides: [
          { metric: 'weight', entity: 'sensor.withings_weight' },
          { metric: 'resting_heart_rate', entity: 'sensor.garmin_resting_heart_rate' },
          { metric: 'sleep_score', entity: 'sensor.oura_sleep_score' },
        ],
      }),
    ],
  },
  'health-styled': {
    cards: [
      health({
        entity: 'person.ioana',
        look: { preset: 'cyber-neon' },
        goals: [{ metric: 'steps', value: 6000 }],
        elements: {
          ring_steps: { color: '#ff5d8f', width: 12 },
          ring_track: { opacity: 0.4 },
          name: { font_family: 'serif', font_size: 18 },
          core: { color: 'accent2' },
        },
        rules: [
          {
            entity: 'sensor.ioanas_iphone_health_steps',
            operator: '>',
            value: 5000,
            element: 'core',
            style: { color: '#3ddc84' },
          },
        ],
      }),
      health({
        entity: 'person.ioana',
        variant: 'summary',
        show_footer: false,
        elements: {
          tile: { radius: 4 },
          numeral: { font_family: 'mono' },
          bar: { color: '#ffb020' },
        },
      }),
    ],
  },
};
