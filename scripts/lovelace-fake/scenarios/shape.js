const POWER = [
  'sensor.oven_power',
  'sensor.washer_power',
  'sensor.office_power',
  'sensor.lights_power',
  'sensor.tv_power',
  'sensor.fridge_power',
  'sensor.router_power',
  'sensor.dishwasher_power',
];
const ROOM_ROWS = [
  { entity: 'sensor.oven_power', group: 'Kitchen' },
  { entity: 'sensor.fridge_power', group: 'Kitchen' },
  { entity: 'sensor.dishwasher_power', group: 'Kitchen' },
  { entity: 'sensor.tv_power', group: 'Living room' },
  { entity: 'sensor.lights_power', group: 'Living room' },
  { entity: 'sensor.office_power', group: 'Office' },
  { entity: 'sensor.router_power', group: 'Office' },
  { entity: 'sensor.washer_power', group: 'Laundry' },
];
const pie = (extra, cols = 12) => ({
  cols,
  config: {
    type: 'custom:doshy-pie',
    name: 'Power by device',
    icon: 'mdi:flash',
    entities: POWER,
    ...extra,
  },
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

const bar = (extra, cols = 12) => ({
  cols,
  config: {
    type: 'custom:doshy-bar',
    name: 'Power by device',
    icon: 'mdi:flash',
    entities: POWER,
    ...extra,
  },
});
const PROGRESS = [
  { entity: 'sensor.battery_level', name: 'House battery', icon: 'mdi:battery' },
  { entity: 'sensor.disk_used', name: 'Disk', icon: 'mdi:harddisk' },
  { entity: 'sensor.cpu_load', name: 'CPU', icon: 'mdi:cpu-64-bit' },
  { entity: 'sensor.mem_used', name: 'Memory', icon: 'mdi:memory' },
  { entity: 'sensor.battery_phone', name: 'Phone', icon: 'mdi:cellphone' },
];
const TRAFFIC = [
  { operator: '>', value: 80, element: 'bar', style: { color: '#ff4d5e' } },
  { operator: 'between', value: 50, value2: 80, element: 'bar', style: { color: '#ffb02e' } },
  { operator: '<', value: 50, element: 'bar', style: { color: '#34d399' } },
];
const STACKED = [
  {
    name: 'Kitchen',
    icon: 'mdi:silverware-fork-knife',
    stack: [
      { entity: 'sensor.oven_power', name: 'Oven' },
      { entity: 'sensor.fridge_power', name: 'Fridge' },
      { entity: 'sensor.dishwasher_power', name: 'Dishwasher' },
    ],
  },
  { name: 'Living room', icon: 'mdi:sofa', stack: ['sensor.tv_power', 'sensor.lights_power'] },
  { name: 'Office', icon: 'mdi:desk', stack: ['sensor.office_power', 'sensor.router_power'] },
  { name: 'Laundry', icon: 'mdi:washing-machine', stack: ['sensor.washer_power'] },
];
const BULLET = [
  { entity: 'sensor.kitchen_energy', target: 5, name: 'Kitchen' },
  { entity: 'sensor.living_energy', target: 5, name: 'Living room' },
  { entity: 'sensor.bedroom_energy', target: 3, name: 'Bedroom' },
  { entity: 'sensor.office_energy', target: 4, name: 'Office' },
];

const SCORES = [
  'sensor.score_comfort',
  'sensor.score_air',
  'sensor.score_light',
  'sensor.score_noise',
  'sensor.score_energy',
  'sensor.score_security',
];
const radar = (extra, cols = 12) => ({
  cols,
  config: {
    type: 'custom:doshy-radar',
    name: 'Home score',
    icon: 'mdi:home-heart',
    entities: SCORES.map((entity) => ({ entity, max: 100, target: 80 })),
    ...extra,
  },
});
const tree = (extra, cols = 12) => ({
  cols,
  config: {
    type: 'custom:doshy-treemap',
    name: 'Power by device',
    icon: 'mdi:flash',
    entities: POWER,
    ...extra,
  },
});

export const scenarios = {
  radar: {
    cards: [
      radar({}),
      radar({
        name: 'Outline, circle rings',
        fill: false,
        shape: 'circle',
        smooth: true,
        rings: 5,
        ring_labels: true,
      }),
      radar({
        name: 'Four series',
        series: [
          { name: 'Now' },
          { name: 'Target', source: 'target' },
          { name: 'Last week', source: 'values', values: '70, 55, 60, 60, 80, 70' },
          { name: 'Last year', source: 'values', values: '60, 70, 50, 40, 70, 90', dash: '3 3' },
        ],
      }),
    ],
  },
  'radar-modes': {
    cards: [
      radar({
        name: '3 axes',
        entities: SCORES.slice(0, 3).map((entity) => ({ entity, max: 100 })),
      }),
      radar({
        name: '12 axes (attribute rows)',
        entity: 'sensor.rooms_energy',
        attribute: 'breakdown',
      }),
      radar({
        name: 'Per axis scale, names and values',
        scale: 'axis',
        labels: 'name_value',
        entities: [
          'sensor.oven_power',
          'sensor.washer_power',
          'sensor.battery_level',
          'sensor.cpu_load',
          'sensor.living_temperature',
        ],
      }),
      radar({ name: 'Too few', entities: SCORES.slice(0, 2) }),
    ],
  },
  'radar-fine': {
    cards: [
      radar({
        name: 'Fine tuned',
        elements: {
          area: { fill: 0.35, gradient: true },
          line: { width: 3, glow: 40 },
          marker: { width: 4 },
          axis_label: { font_size: 13, font_weight: 800 },
          ring: { dash: '2 3' },
        },
        show_axes: false,
      }),
    ],
  },
  'radar-eco': {
    cards: [
      radar({ performance: 'eco', name: 'Eco' }),
      radar({ performance: 'full', name: 'Full' }),
    ],
  },
  'radar-looks': { cards: LOOKS.map((p) => radar({ look: { preset: p }, name: p }, 6)) },
  treemap: {
    cards: [
      tree({}),
      tree({ name: 'Colour by value', color_by: 'value' }),
      tree({ name: 'Rooms and devices', entities: ROOM_ROWS, nested: true, color_by: 'group' }),
    ],
  },
  'treemap-modes': {
    cards: [
      tree({
        name: 'Energy by room (attribute)',
        entities: undefined,
        entity: 'sensor.rooms_energy',
        attribute: 'breakdown',
        label_content: 'name_percent',
        chart_height: 200,
      }),
      tree({
        name: 'Only names, square',
        label_content: 'name',
        gap: 6,
        corner: 4,
        show_icon: false,
      }),
      tree({
        name: 'Rules and elements',
        rules: [
          { operator: '>', value: 1000, element: 'cell', style: { color: '#ff3d5a', glow: 50 } },
        ],
        elements: { name: { font_size: 14 }, value: { color: '#fff700' } },
      }),
    ],
  },
  'treemap-eco': {
    cards: [tree({ performance: 'eco', name: 'Eco' }), tree({ performance: 'full', name: 'Full' })],
  },
  'treemap-states': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-treemap', name: 'Nothing configured' } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-treemap',
          name: 'Unavailable',
          entities: ['sensor.unavailable_demo'],
        },
      },
      { cols: 12, config: { type: 'custom:doshy-treemap', name: 'Invalid', color_by: 'rainbow' } },
    ],
  },
  'treemap-looks': {
    cards: LOOKS.map((p) => tree({ look: { preset: p }, name: p, chart_height: 200 }, 6)),
  },
  bar: {
    cards: [
      bar({ mode: 'bars' }),
      bar({ mode: 'ranking', top: 5, name: 'Top 5' }),
      bar({ mode: 'bars', layout: 'vertical', name: 'Vertical', show_icon: false }),
    ],
  },
  'bar-modes': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Progress',
          mode: 'progress',
          entities: PROGRESS,
          value_position: 'inside',
          thickness: 18,
          rules: TRAFFIC,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Bullet: energy today against target',
          mode: 'bullet',
          entities: BULLET,
          thickness: 26,
          unit: 'kWh',
          grid: true,
          max: 8,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Stacked',
          entities: STACKED,
          grid: true,
          thickness: 18,
        },
      },
    ],
  },
  'bar-vertical': {
    cards: [
      bar({ layout: 'vertical', mode: 'ranking', name: 'Ranking, vertical', chart_height: 200 }),
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Stacked vertical',
          layout: 'vertical',
          entities: STACKED,
          thickness: 28,
          chart_height: 200,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Bullet vertical',
          mode: 'bullet',
          layout: 'vertical',
          entities: BULLET,
          thickness: 36,
        },
      },
    ],
  },
  'bar-fine': {
    cards: [
      bar({
        name: 'Fine tuned',
        thickness: 22,
        gap: 8,
        rounded: false,
        value_position: 'inside',
        grid: true,
        elements: {
          bar: { glow: 40, gradient_to: '#ff7ad9' },
          track: { background: 'rgba(255,255,255,.04)' },
          name: { font_weight: 800 },
          value: { color: '#fff' },
        },
        rules: [
          {
            operator: '>',
            value: 1000,
            element: 'bar',
            style: { color: '#ff3d5a', animation: 'pulse' },
          },
        ],
      }),
    ],
  },
  'bar-eco': {
    cards: [
      bar({ performance: 'eco', name: 'Eco', mode: 'ranking' }),
      bar({ performance: 'full', name: 'Full', mode: 'ranking' }),
    ],
  },
  'bar-states': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-bar', name: 'Nothing configured' } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-bar',
          name: 'Unavailable',
          entities: ['sensor.unavailable_demo', 'sensor.oven_power'],
        },
      },
      { cols: 12, config: { type: 'custom:doshy-bar', name: 'Invalid', mode: 'zigzag' } },
    ],
  },
  'bar-looks': {
    cards: LOOKS.map((p) => bar({ look: { preset: p }, name: p, mode: 'ranking', top: 4 }, 6)),
  },
  pie: {
    cards: [
      pie({}),
      pie({ variant: 'pie', labels: 'inside', name: 'Pie' }),
      pie({ variant: 'half', name: 'Half donut', legend: 'bottom' }),
      pie({ variant: 'rose', name: 'Rose' }),
    ],
  },
  'pie-sunburst': {
    cards: [
      pie({
        variant: 'sunburst',
        name: 'Rooms and devices',
        entities: ROOM_ROWS,
        labels: 'inside',
      }),
      pie({
        variant: 'donut',
        other_min_percent: 5,
        other_label: 'Small stuff',
        name: 'Other bucket',
        labels: 'outside',
        label_content: 'name_percent',
      }),
    ],
  },
  'pie-attr': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-pie',
          name: 'Energy by room',
          entity: 'sensor.rooms_energy',
          attribute: 'breakdown',
          palette: 'mono',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-pie',
          name: 'Devices',
          entity: 'sensor.rooms_energy',
          attribute: 'devices',
          variant: 'sunburst',
        },
      },
    ],
  },
  'pie-rules': {
    cards: [
      pie({
        name: 'Rules and per slice',
        entities: [
          { entity: 'sensor.oven_power', color: '#ff7a1a', name: 'Oven' },
          { entity: 'sensor.washer_power' },
          { entity: 'sensor.office_power' },
          { entity: 'sensor.tv_power' },
        ],
        rules: [
          { operator: '>', value: 1000, element: 'slice', style: { color: '#ff3d5a', glow: 60 } },
        ],
        elements: { center_value: { color: 'accent2' }, legend_item: { font_size: 12 } },
        center_label: 'Load',
      }),
    ],
  },
  'pie-eco': {
    cards: [
      pie({ performance: 'eco', name: 'Eco' }),
      pie({ performance: 'full', name: 'Full', elements: { slice: { gradient: true } } }),
    ],
  },
  'pie-states': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-pie', name: 'Nothing configured' } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-pie',
          name: 'Unavailable',
          entities: ['sensor.unavailable_demo'],
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-pie', name: 'Missing', entities: ['sensor.nope_nothing'] },
      },
      { cols: 12, config: { type: 'custom:doshy-pie', name: 'Invalid', variant: 'bogus' } },
    ],
  },
  'pie-looks': { cards: LOOKS.map((p) => pie({ look: { preset: p }, name: p }, 6)) },
};
