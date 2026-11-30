// Scenarios of doshy-energy-bars and doshy-energy-sankey. The statistics come from scripts/lovelace-fake/energy-stats-fake.js (sensor.estats_*): a household with solar, a 5 kWh
// battery, a heat pump, a dryer, an EV charger and a fridge. Open `?s=<name>&prefs=estats` to let the cards read the Energy dashboard preferences of that household.
const S = (n) => `sensor.estats_${n}`;
const own = {
  solar_entities: [S('solar')],
  grid_import_entities: [S('import')],
  grid_export_entities: [S('export')],
  battery_out_entities: [S('battery_out')],
  battery_in_entities: [S('battery_in')],
  device_entities: [
    { entity: S('hp'), name: 'Heat pump' },
    { entity: S('dryer'), name: 'Dryer' },
    { entity: S('ev'), name: 'EV charger' },
    { entity: S('fridge'), name: 'Fridge' },
  ],
};
const bars = (extra = {}) => ({
  type: 'custom:doshy-energy-bars',
  ...own,
  source: 'manual',
  ...extra,
});
const sankey = (extra = {}) => ({
  type: 'custom:doshy-energy-sankey',
  ...own,
  source: 'manual',
  ...extra,
});
const looks = [
  'aurora',
  'cyber-neon',
  'synthwave',
  'holo-glass',
  'midnight-ink',
  'paper-light',
  'brutalist',
  'terminal-green',
  'sunset-mesh',
  'mono-minimal',
  'candy-pop',
  'classic',
];

export const scenarios = {
  'energy-bars': {
    cards: [{ cols: 12, config: bars({ price: 0.28, export_price: 0.09, co2_factor: 210 }) }],
  },
  'energy-bars-day': {
    cards: [{ cols: 12, config: bars({ period: 'day', price: 0.28, co2_factor: 210 }) }],
  },
  'energy-bars-week': {
    cards: [{ cols: 12, config: bars({ period: 'week', price: 0.28, co2_factor: 210 }) }],
  },
  'energy-bars-month': {
    cards: [{ cols: 12, config: bars({ period: 'month', price: 0.28, export_price: 0.09 }) }],
  },
  'energy-bars-year': {
    cards: [
      {
        cols: 12,
        config: bars({ period: 'year', price: 0.28, export_price: 0.09, co2_factor: 210 }),
      },
    ],
  },
  'energy-bars-modes': {
    cards: [
      { cols: 12, config: bars({ period: 'week', mode: 'grouped', name: 'Grouped' }) },
      { cols: 12, config: bars({ period: 'week', mode: 'consumption', name: 'Consumption only' }) },
      { cols: 12, config: bars({ period: 'week', mode: 'production', name: 'Production only' }) },
    ],
  },
  'energy-bars-dashboard': {
    cards: [{ cols: 12, config: { type: 'custom:doshy-energy-bars', period: 'month' } }],
  },
  'energy-bars-prices': {
    cards: [
      {
        cols: 12,
        config: bars({
          name: 'Price entity',
          price_entity: 'sensor.electricity_price',
          export_price: 0.08,
          co2_entity: 'sensor.co2',
        }),
      },
      { cols: 12, config: bars({ name: 'No price, no CO2' }) },
    ],
  },
  'energy-bars-missing': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-energy-bars', source: 'manual', name: 'Nothing set' },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          grid_import_entities: [S('import')],
          name: 'Grid only (no solar, no export)',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          solar_entities: [S('nodata_solar')],
          grid_import_entities: [S('nodata_solar')],
          name: 'Sources without any data',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          solar_entities: [S('solar')],
          grid_import_entities: [S('import')],
          name: 'Solar and import, no export',
        },
      },
    ],
  },
  'energy-bars-odd': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          period: 'month',
          grid_import_entities: [S('odd_import')],
          solar_entities: [S('solar')],
          name: 'Negative, missing and NaN rows',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          period: 'month',
          grid_import_entities: [S('reset_import')],
          solar_entities: [S('solar')],
          name: 'Meter that resets (state only)',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-bars',
          source: 'manual',
          period: 'week',
          solar_entities: [S('wh_solar')],
          grid_import_entities: [S('import')],
          name: 'A Wh meter next to kWh',
        },
      },
    ],
  },
  'energy-bars-fine': {
    cards: [
      {
        cols: 12,
        config: bars({
          period: 'week',
          name: 'Fine tuned',
          icon: 'mdi:solar-power',
          price: 0.3,
          elements: {
            title: { color: 'accent2', font_size: 18, font_weight: 800 },
            bar_import: { color: '#ff6b6b', gradient: true, gradient_to: '#ffb3b3' },
            bar_solar: { color: '#ffd23f', width: 22, glow: 30 },
            bar_export: { color: '#7bdff2', dash: '3 2' },
            bar_battery: { color: '#b2f7ef' },
            grid: { color: 'accent', opacity: 0.25, dash: '2 4' },
            axis_x: { color: 'accent2', font_size: 12 },
            ring_self_sufficiency: { color: '#ffd23f', width: 12 },
            ring_self_consumption: { color: '#7bdff2', width: 5, glow: 40 },
            total: { background: 'rgb(0 0 0 / .18)', radius: 6 },
            delta: { color: '#fff', background: '#3a86ff' },
            tooltip: { background: '#111', color: '#ffd23f' },
            legend: { font_size: 11, opacity: 0.8 },
          },
          rules: [
            {
              entity: 'sensor.power_now',
              operator: '>',
              value: 1000,
              element: 'cost',
              style: { color: '#ff5555' },
            },
          ],
        }),
      },
    ],
  },
  'energy-bars-narrow': {
    cards: [{ cols: 12, config: bars({ period: 'week', price: 0.28, co2_factor: 210 }) }],
  },
  'energy-bars-looks': {
    cards: looks.map((preset) => ({
      cols: 6,
      config: bars({
        period: 'week',
        name: preset,
        look: { preset },
        price: 0.28,
        show_totals: false,
      }),
    })),
  },
  'energy-bars-eco': {
    cards: [
      { cols: 12, config: bars({ period: 'week', performance: 'eco', price: 0.28 }) },
      { cols: 12, config: bars({ period: 'week', performance: 'full', price: 0.28 }) },
    ],
  },

  'energy-sankey': { cards: [{ cols: 12, config: sankey({ period: 'day' }) }] },
  'energy-sankey-week': { cards: [{ cols: 12, config: sankey({ period: 'week' }) }] },
  'energy-sankey-month': { cards: [{ cols: 12, config: sankey({ period: 'month' }) }] },
  'energy-sankey-year': { cards: [{ cols: 12, config: sankey({ period: 'year' }) }] },
  'energy-sankey-live': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-sankey',
          mode: 'live',
          source: 'manual',
          live_solar: 'sensor.solar_power',
          live_grid: 'sensor.grid_power',
          live_battery: 'sensor.battery_power',
          live_devices: ['sensor.heat_pump_power', 'sensor.dryer_power', 'sensor.ev_power'],
        },
      },
    ],
  },
  'energy-sankey-dashboard': {
    cards: [{ cols: 12, config: { type: 'custom:doshy-energy-sankey', period: 'month' } }],
  },
  'energy-sankey-missing': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-energy-sankey', source: 'manual', name: 'Nothing set' },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-sankey',
          source: 'manual',
          grid_import_entities: [S('import')],
          name: 'Grid only',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-energy-sankey',
          source: 'manual',
          grid_import_entities: [S('import')],
          device_entities: [S('hp'), S('dryer')],
          name: 'Grid and two devices',
        },
      },
      {
        cols: 12,
        config: sankey({
          name: 'No battery',
          battery_out_entities: [],
          battery_in_entities: [],
          period: 'week',
        }),
      },
    ],
  },
  'energy-sankey-fine': {
    cards: [
      {
        cols: 12,
        config: sankey({
          name: 'Fine tuned',
          period: 'week',
          max_devices: 3,
          elements: {
            title: { color: 'accent2', font_weight: 800 },
            node: { radius: 4 },
            node_solar: { color: '#ffd23f', glow: 40 },
            node_grid: { color: '#ff6b6b' },
            node_home: { color: '#ffffff', opacity: 0.9 },
            band: { fill: 0.35 },
            band_solar: { color: '#ffd23f', fill: 0.6 },
            band_grid: { color: '#ff6b6b' },
            label: { font_size: 12, font_weight: 700 },
            value: { color: 'accent2' },
            legend: { opacity: 0.7 },
            tooltip: { background: '#111', color: '#ffd23f' },
          },
        }),
      },
    ],
  },
  'energy-sankey-looks': {
    cards: looks.map((preset) => ({
      cols: 6,
      config: sankey({ period: 'week', name: preset, look: { preset } }),
    })),
  },
  'energy-sankey-eco': {
    cards: [
      { cols: 12, config: sankey({ period: 'week', performance: 'eco' }) },
      { cols: 12, config: sankey({ period: 'week', performance: 'full' }) },
    ],
  },
};
