// doshy-power-now scenarios (sensors from scripts/lovelace-fake/energy-flow-fake.js and the base household).
const p = (sit, node) => `sensor.ef_${sit}_${node}_power`;
const flows = {
  solar_entity: p('day', 'solar'),
  grid_entity: p('day', 'grid'),
  battery_entity: p('day', 'battery'),
};

export const scenarios = {
  'pnow-basic': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-power-now', entity: 'sensor.power_now', name: 'House power' },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('day', 'home'),
          name: 'Home',
          price_entity: 'sensor.electricity_price',
          ...flows,
          show_max: true,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('day', 'home'),
          name: 'Home ring',
          layout: 'ring',
          price: 0.31,
          ...flows,
        },
      },
    ],
  },
  'pnow-levels': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('night', 'hp'),
          name: 'Heat pump (low)',
          layout: 'ring',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('cloudy', 'grid'),
          name: 'Grid (mid, kW)',
          layout: 'ring',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('ev', 'ev'),
          name: 'EV (high, kW)',
          layout: 'ring',
          gauge_max: 11000,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('ev', 'ev'),
          name: 'Steps, no blend',
          smooth_colors: false,
        },
      },
    ],
  },
  'pnow-sparks': {
    cards: ['area', 'line', 'none'].map((sparkline) => ({
      cols: 12,
      config: {
        type: 'custom:doshy-power-now',
        entity: p('day', 'home'),
        name: `Sparkline ${sparkline}`,
        sparkline,
        minutes: sparkline === 'line' ? 120 : 30,
      },
    })),
  },
  'pnow-style': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('ev', 'home'),
          name: 'Fine tuned',
          icon: 'mdi:home-lightning-bolt',
          price: 0.27,
          currency: 'EUR',
          levels: [
            { above: 0, color: '#22d3ee' },
            { above: 3000, color: '#a78bfa' },
            { above: 8000, color: '#ff5d8f' },
          ],
          ...flows,
          elements: {
            value: { font_size: 64, font_weight: 800 },
            sparkline: { width: 3, glow: 40 },
            sparkline_area: { fill: 0.6 },
            max_marker: { dash: '2 3', color: '#ffd23f' },
            chip: { background: 'rgb(0 0 0 / .2)' },
          },
          rules: [{ operator: '>', value: 8000, element: 'value', style: { animation: 'pulse' } }],
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('day', 'home'),
          name: 'Neon ring',
          layout: 'ring',
          look: { preset: 'cyber-neon' },
          ...flows,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: p('day', 'home'),
          name: 'Eco',
          performance: 'eco',
          ...flows,
        },
      },
    ],
  },
  'pnow-missing': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-power-now' } },
      {
        cols: 12,
        config: { type: 'custom:doshy-power-now', entity: 'sensor.ef_gone_power', name: 'Gone' },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-power-now',
          entity: 'sensor.ef_energy_not_power',
          name: 'Energy sensor, not power',
        },
      },
      { cols: 12, config: { type: 'custom:doshy-power-now', entity: 'sensor.does_not_exist' } },
    ],
  },
};
