// doshy-energy-flow scenarios. Situations come from scripts/lovelace-fake/energy-flow-fake.js (sensor.ef_<situation>_<node>_power). Use ?prefs=eflow for eflow-auto and
// ?prefs=eflowstats for eflow-auto-stats (power from statistics).
const e = (sit, node) => `sensor.ef_${sit}_${node}_power`;
const full = (sit, extra = {}) => ({
  type: 'custom:doshy-energy-flow',
  solar: { entity: e(sit, 'solar') },
  grid: { entity: e(sit, 'grid') },
  battery: { entity: e(sit, 'battery'), soc_entity: `sensor.ef_${sit}_soc`, capacity_kwh: 10.5 },
  home: { entity: e(sit, 'home') },
  ev: { entity: e(sit, 'ev') },
  heat_pump: { entity: e(sit, 'hp') },
  water_heater: { entity: e(sit, 'wh') },
  ...extra,
});
const LAYOUTS = ['diagram', 'sankey_live', 'orbit', 'compact'];
const DEVICES = Array.from({ length: 8 }, (_, i) => ({ entity: `sensor.ef_dev${i + 1}_power` }));

export const scenarios = {
  'eflow-wide': {
    cards: LAYOUTS.map((layout) => ({
      cols: layout === 'compact' ? 12 : 6,
      config: full('day', { layout, name: `Energy ${layout}` }),
    })),
  },
  'eflow-layouts': {
    cards: LAYOUTS.map((layout) => ({ cols: 12, config: full('day', { layout, name: 'Energy' }) })),
  },
  'eflow-diagram': {
    cards: [{ cols: 12, config: full('day', { name: 'Energy now', icon: 'mdi:flash' }) }],
  },
  'eflow-night': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: {
        type: 'custom:doshy-energy-flow',
        layout,
        battery: { entity: e('night', 'battery'), soc_entity: 'sensor.ef_night_soc' },
        grid: { entity: e('night', 'grid') },
        home: { entity: e('night', 'home') },
        heat_pump: { entity: e('night', 'hp') },
      },
    })),
  },
  'eflow-export': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: {
        type: 'custom:doshy-energy-flow',
        layout,
        solar: { entity: e('export', 'solar') },
        grid: { entity: e('export', 'grid') },
        home: { entity: e('export', 'home') },
      },
    })),
  },
  'eflow-import': {
    cards: LAYOUTS.map((layout) => ({ cols: 12, config: full('cloudy', { layout }) })),
  },
  'eflow-ev': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: {
        ...full('ev', { layout }),
        battery: undefined,
        ev: { entity: e('ev', 'ev'), soc_entity: 'sensor.ef_ev_evsoc' },
      },
    })),
  },
  'eflow-discharge': {
    cards: LAYOUTS.map((layout) => ({ cols: 12, config: full('dis', { layout }) })),
  },
  'eflow-partial': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Solar and home only',
          solar: { entity: e('export', 'solar') },
          home: { entity: e('export', 'home') },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Grid only, derived home',
          grid: { entity: e('cloudy', 'grid') },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'kW sensors',
          solar: { entity: 'sensor.ef_kw_solar_power' },
          home: { entity: 'sensor.ef_kw_home_power' },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Inverted grid and battery',
          grid: { entity: 'sensor.ef_inv_grid_power', invert: true },
          battery: { entity: 'sensor.ef_inv_bat_power', invert: true },
          home: { entity: e('night', 'home') },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Separate import and export sensors',
          solar: { entity: e('day', 'solar') },
          grid: {
            entity: 'sensor.ef_import_only_power',
            export_entity: 'sensor.ef_export_only_power',
          },
          battery: {
            entity: 'sensor.ef_discharge_only_power',
            charge_entity: 'sensor.ef_charge_only_power',
          },
          home: { entity: e('day', 'home') },
        },
      },
    ],
  },
  'eflow-missing': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Unavailable and unknown entities',
          solar: { entity: 'sensor.ef_gone_power' },
          grid: { entity: 'sensor.does_not_exist' },
          home: { entity: 'sensor.ef_energy_not_power' },
        },
      },
      { cols: 12, config: { type: 'custom:doshy-energy-flow', name: 'Nothing chosen' } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          name: 'Home only',
          home: { entity: e('day', 'home') },
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-energy-flow', name: 'Bad config', layout: 'wheel' },
      },
    ],
  },
  'eflow-many': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: full('day', {
        layout,
        devices: DEVICES.map((d, i) => ({
          ...d,
          icon: [
            'mdi:stove',
            'mdi:tumble-dryer',
            'mdi:dishwasher',
            'mdi:fridge',
            'mdi:washing-machine',
            'mdi:desk',
            'mdi:pool',
            'mdi:television',
          ][i],
        })),
        hide_idle: false,
      }),
    })),
  },
  'eflow-auto': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: {
        type: 'custom:doshy-energy-flow',
        source: 'energy_dashboard',
        layout,
        name: 'From the Energy dashboard',
      },
    })),
  },
  'eflow-auto-stats': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-flow',
          source: 'energy_dashboard',
          name: 'Power from statistics',
        },
      },
    ],
  },
  'eflow-eco': {
    cards: LAYOUTS.map((layout) => ({
      cols: 12,
      config: full('day', { layout, performance: 'eco', name: `Eco ${layout}` }),
    })),
  },
  'eflow-style': {
    cards: [
      {
        cols: 12,
        config: full('day', {
          name: 'Fine tuned',
          show_legend: true,
          stats: ['self_sufficiency', 'self_consumption', 'balance'],
          particle_density: 1.6,
          speed: 1.4,
          elements: {
            solar: { color: '#ffd23f', glow: 60, text: 'Roof' },
            grid: { color: '#ff5d8f', text: 'Mains' },
            edge: { glow: 40 },
            particle: { width: 5 },
            node_value: { font_weight: 800 },
            soc_ring: { width: 6 },
          },
          rules: [
            {
              entity: e('day', 'battery'),
              operator: '<',
              value: 0,
              element: 'battery',
              style: { color: '#7cf29a', animation: 'breathe' },
            },
          ],
        }),
      },
      {
        cols: 12,
        config: full('day', { name: 'Neon', look: { preset: 'cyber-neon' }, layout: 'orbit' }),
      },
      {
        cols: 12,
        config: full('day', {
          name: 'Candy',
          look: { preset: 'candy-pop' },
          layout: 'sankey_live',
        }),
      },
      {
        cols: 12,
        config: full('day', {
          name: 'Terminal',
          look: { preset: 'terminal-green' },
          layout: 'compact',
        }),
      },
    ],
  },
};
