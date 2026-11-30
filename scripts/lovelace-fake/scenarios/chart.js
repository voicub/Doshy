// Scenarios of doshy-chart for the fake Lovelace page: every type, stacked, dual axis, bands, compare, thresholds, annotations, 12 series, edge cases, the Looks.
// (`chart_type` is the chart's own type: `type` is the Lovelace card type.)
const C = 'custom:doshy-chart';
const T = 'sensor.living_temperature';
const rows = (...ids) => ids.map((entity) => ({ entity }));
const chart = (config, cols = 6, height = 6) => ({
  cols,
  rows: height,
  config: { type: C, ...config },
});
const LOOKS = [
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
const ALL12 = [
  'sensor.power_now',
  'sensor.solar_power',
  'sensor.heat_pump_power',
  'sensor.dryer_power',
  'sensor.ev_power',
  'sensor.battery_power',
  'sensor.pattern_power',
  'sensor.dense_power',
  'sensor.living_temperature',
  'sensor.outside_temperature',
  'sensor.living_humidity',
  'sensor.battery_level',
];
const POWER3 = ['sensor.power_now', 'sensor.solar_power', 'sensor.heat_pump_power'];

export const scenarios = {
  'chart-stub': { cards: [chart({ entity: T }, 12)] },
  'chart-types': {
    cards: [
      chart({ entity: T, name: 'Line', chart_type: 'line' }),
      chart({ entity: T, name: 'Area' }),
      chart({ entity: 'sensor.power_now', name: 'Step', chart_type: 'step' }),
      chart({ entity: T, name: 'Spline', chart_type: 'spline' }),
      chart({
        entity: 'sensor.power_now',
        name: 'Bars, last 7 days',
        chart_type: 'bar',
        period: 'week',
      }),
      chart({ entity: T, name: 'Scatter', chart_type: 'scatter' }),
    ],
  },
  'chart-stacked': {
    cards: [
      chart({
        name: 'Stacked bars',
        chart_type: 'stacked_bar',
        period: 'week',
        series: rows(...POWER3),
      }),
      chart({ name: 'Stacked area', chart_type: 'stacked_area', series: rows(...POWER3) }),
      chart({
        name: 'Grouped bars',
        chart_type: 'grouped_bar',
        period: 'week',
        series: rows(...POWER3),
      }),
      chart({
        name: 'Mixed: bars and a line',
        chart_type: 'bar',
        period: 'week',
        series: [
          { entity: 'sensor.power_now', name: 'House' },
          { entity: 'sensor.solar_power', name: 'Solar', type: 'line', color: '#fbbf24', width: 3 },
        ],
      }),
    ],
  },
  'chart-dual': {
    cards: [
      chart({
        name: 'Temperature and humidity',
        series: [
          { entity: T, name: 'Temperature' },
          { entity: 'sensor.living_humidity', name: 'Humidity', type: 'line', fill: 0 },
        ],
        chart_type: 'area',
      }),
      chart({
        name: 'Explicit axes',
        chart_type: 'line',
        series: [
          { entity: 'sensor.power_now', axis: 'left' },
          { entity: 'sensor.battery_level', axis: 'right', dash: '6 4' },
          { entity: 'sensor.solar_power', axis: 'left', unit: 'kW' },
        ],
      }),
      chart({
        name: 'Three units (one cannot share)',
        chart_type: 'line',
        series: rows(T, 'sensor.living_humidity', 'sensor.power_now'),
      }),
      chart({
        name: 'Unit conversion',
        chart_type: 'line',
        series: [
          { entity: 'sensor.power_now', unit: 'kW', name: 'House kW' },
          { entity: 'sensor.living_temperature', unit: '°F', axis: 'right', name: 'Living F' },
        ],
      }),
    ],
  },
  'chart-bands': {
    cards: [
      chart({
        name: 'History band, last 24 hours',
        chart_type: 'line',
        series: [{ entity: T, show_min_max: true, aggregate: 'mean' }],
      }),
      chart({
        name: 'Statistics band, 30 days',
        period: 'month',
        chart_type: 'line',
        series: [{ entity: T, show_min_max: true }],
      }),
      chart({
        name: 'Two bands, 7 days',
        period: 'week',
        chart_type: 'spline',
        series: [
          { entity: T, show_min_max: true },
          { entity: 'sensor.outside_temperature', show_min_max: true },
        ],
      }),
      chart({
        name: 'Statistics: max per day',
        period: 'month',
        chart_type: 'bar',
        series: [{ entity: 'sensor.power_now', aggregate: 'max', name: 'Peak' }],
      }),
    ],
  },
  'chart-compare': {
    cards: [
      chart({
        name: 'Today and yesterday',
        compare: true,
        chart_type: 'area',
        entity: 'sensor.drifting_temperature',
      }),
      chart({
        name: 'Bars against the week before',
        compare: true,
        chart_type: 'bar',
        period: 'week',
        entity: 'sensor.drifting_temperature',
      }),
      chart({
        name: 'This month and last',
        compare: true,
        period: 'month',
        chart_type: 'line',
        entity: 'sensor.drifting_temperature',
      }),
      chart({
        name: 'Two series compare',
        compare: true,
        chart_type: 'line',
        series: rows(T, 'sensor.outside_temperature'),
      }),
    ],
  },
  'chart-guides': {
    cards: [
      chart({
        name: 'Thresholds and a zone',
        entity: T,
        y_min: 14,
        thresholds: [
          { value: 22, label: 'Too warm', color: '#ff6b6b', zone: 'above' },
          { value: 18, label: 'Target', color: '#34d399', dash: '2 3' },
        ],
      }),
      chart({
        name: 'Annotations',
        entity: T,
        annotations: [
          { time: '-6h', text: 'Window opened', color: '#fbbf24' },
          { time: '-14h', value: 20, text: 'Heating on' },
          { value: 18, text: 'night level', axis: 'left' },
        ],
      }),
      chart({
        name: 'Value labels',
        entity: T,
        value_labels: 'extremes',
        chart_type: 'spline',
        markers: 'last',
      }),
      chart({
        name: 'Right axis threshold',
        chart_type: 'line',
        series: [{ entity: T }, { entity: 'sensor.power_now', axis: 'right' }],
        thresholds: [
          {
            value: 1500,
            axis: 'right',
            label: '1.5 kW',
            color: '#f97316',
            zone: 'above',
            zone_opacity: 0.12,
          },
        ],
      }),
    ],
  },
  'chart-12': {
    cards: [
      chart(
        {
          name: 'Twelve series',
          chart_type: 'line',
          period: 'day',
          series: rows(...ALL12.slice(0, 8)).concat(
            rows(...ALL12.slice(8)).map((r) => ({ ...r, axis: 'right' })),
          ),
        },
        12,
        7,
      ),
    ],
  },
  'chart-12-power': {
    cards: [
      chart(
        {
          name: 'Twelve power series',
          chart_type: 'stacked_area',
          series: rows(...ALL12.slice(0, 8)),
        },
        12,
        7,
      ),
    ],
  },
  'chart-dense': {
    cards: [
      chart(
        {
          name: 'Dense power (5000 points)',
          entity: 'sensor.dense_power',
          chart_type: 'line',
          downsample: 'minmax',
        },
        12,
        5,
      ),
      chart({ name: 'Dense power, lttb', entity: 'sensor.dense_power', chart_type: 'area' }, 12, 5),
    ],
  },
  'chart-edge': {
    cards: [
      chart({ name: 'One reading', entity: 'sensor.one_point', period: 'hour' }),
      chart({ name: 'No history', entity: 'sensor.nodata_demo' }),
      chart({ name: 'Unavailable stretch', entity: 'sensor.unavailable_demo', chart_type: 'line' }),
      chart({ name: 'A gap in the data', entity: 'sensor.gappy_temperature', chart_type: 'line' }),
      chart({ name: 'Nothing configured' }),
      chart({ name: 'Bad axis type', entity: T, chart_type: 'pie' }),
      chart({
        name: 'Hidden at first',
        chart_type: 'line',
        series: [{ entity: T }, { entity: 'sensor.outside_temperature', hidden: true }],
      }),
      chart({
        name: 'No chips, no axes, no grid',
        entity: T,
        show_periods: false,
        show_axes: false,
        show_grid: false,
      }),
    ],
  },
  'chart-month-year': {
    cards: [
      chart({
        name: 'Month statistics',
        entity: 'sensor.power_now',
        period: 'month',
        chart_type: 'bar',
      }),
      chart({ name: 'Year statistics', entity: T, period: 'year', chart_type: 'area' }),
      chart({
        name: 'Energy per day (change)',
        entity: 'sensor.energy_total',
        period: 'month',
        chart_type: 'bar',
        series: [{ entity: 'sensor.energy_total', name: 'Energy', aggregate: 'change' }],
      }),
      chart({
        name: 'History for the month',
        entity: T,
        period: 'month',
        source: 'history',
        chart_type: 'line',
      }),
    ],
  },
  'chart-looks': {
    cards: LOOKS.map((preset) =>
      chart(
        {
          name: preset,
          look: { preset },
          chart_type: 'area',
          series: [{ entity: T }, { entity: 'sensor.living_humidity', axis: 'right' }],
        },
        6,
        5,
      ),
    ),
  },
  'chart-tiers': {
    cards: [
      chart({
        name: 'Full: draws in, glows',
        performance: 'full',
        entity: T,
        series: [{ entity: T, glow: 50 }],
      }),
      chart({
        name: 'Eco: still, no glow',
        performance: 'eco',
        entity: T,
        series: [{ entity: T, glow: 50 }],
      }),
      chart({
        name: 'Full bars grow',
        performance: 'full',
        chart_type: 'bar',
        period: 'week',
        entity: 'sensor.power_now',
      }),
      chart({
        name: 'Eco bars',
        performance: 'eco',
        chart_type: 'bar',
        period: 'week',
        entity: 'sensor.power_now',
      }),
    ],
  },
  'chart-styled': {
    cards: [
      chart({
        name: 'Finest styling',
        chart_type: 'area',
        series: [
          { entity: T, color: '#38bdf8', glow: 40, width: 3 },
          { entity: 'sensor.outside_temperature', color: '#f472b6', dash: '6 4', fill: 0 },
        ],
        elements: {
          grid: { dash: '2 6', opacity: 0.6 },
          axis_y: { color: '#38bdf8', font_size: 12 },
          axis_x: { font_size: 10 },
          title: { color: 'accent2', font_size: 18 },
          legend: { background: 'rgba(255,255,255,.06)', radius: 12, padding: 4 },
          marker: { size: 10, color: '#fff' },
          period: { radius: 6 },
          tooltip: { background: '#111', radius: 4 },
        },
      }),
      chart({
        name: 'Rules: red above 1 kW',
        entity: 'sensor.power_now',
        chart_type: 'area',
        rules: [{ operator: '>', value: 1000, element: 'line', style: { color: '#ff5555' } }],
      }),
    ],
  },
};
