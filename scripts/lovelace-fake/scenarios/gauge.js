const G = 'custom:doshy-gauge';
const ZONES = [
  { from: 0, to: 30, color: '#ff5d5d' },
  { from: 30, to: 60, color: '#ffb020' },
  { from: 60, to: 100, color: '#3ddc84' },
];
const THERMO_ZONES = [
  { to: 16, color: '#4aa8ff' },
  { to: 24, color: '#3ddc84' },
  { to: 32, color: '#ff5d5d' },
];

export const scenarios = {
  'gauge-radial': {
    cards: [
      { cols: 6, config: { type: G, entity: 'sensor.battery_level', style: 'radial' } },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'radial',
          color_mode: 'zone',
          zones: ZONES,
          show_ticks: true,
          show_tick_labels: true,
          target: 80,
          show_limits: true,
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'radial',
          color_mode: 'gradient',
          zones: ZONES,
          needle: true,
          secondary: '{{ states("sensor.battery_power") }} W charging',
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.living_temperature',
          style: 'radial',
          min: 10,
          max: 30,
          color_mode: 'segments',
          zone_preset: 'blue-red',
          rounded: false,
          extremes: 'day',
        },
      },
    ],
  },
  'gauge-arcs': {
    cards: [
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.power_now',
          style: 'speedometer',
          min: 0,
          max: 4000,
          convert: 'none',
          show_tick_labels: true,
          color_mode: 'zone',
          zone_preset: 'green-red',
          tick_count: 4,
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.power_now',
          style: 'speedometer',
          min: 0,
          max: 4,
          convert: 'w_to_kw',
          decimals: 2,
          needle: true,
          show_limits: true,
          color_mode: 'gradient',
          zone_preset: 'blue-red',
          elements: { needle: { color: 'accent2', glow: 50 } },
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.living_humidity',
          style: 'half',
          color_mode: 'zone',
          zone_preset: 'green-amber-green',
          secondary: 'Comfort 40 to 60 %',
          markers: [
            { value: 40, label: 'Low' },
            { value: 60, label: 'High' },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.solar_power',
          style: 'half',
          min: 0,
          max: 5000,
          needle: true,
          show_ticks: true,
          thickness: 20,
          elements: { arc: { color: '#ffb020', glow: 60 }, track: { opacity: 0.5 } },
        },
      },
    ],
  },
  'gauge-linear': {
    cards: [
      {
        cols: 12,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'linear',
          color_mode: 'gradient',
          zones: ZONES,
          show_ticks: true,
          show_tick_labels: true,
          target: 80,
          show_limits: true,
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.living_humidity',
          style: 'linear',
          color_mode: 'segments',
          zone_preset: 'green-red',
          secondary: 'Inside',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.power_now',
          style: 'linear',
          min: 0,
          max: 3000,
          convert: 'none',
          elements: { arc: { color: 'accent2', glow: 40, width: 22 } },
          rounded: false,
          extremes: 'day',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'linear',
          orientation: 'vertical',
          color_mode: 'zone',
          zones: ZONES,
          show_ticks: true,
          show_tick_labels: true,
          target: 50,
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.living_temperature',
          style: 'linear',
          orientation: 'vertical',
          min: 10,
          max: 30,
          color_mode: 'gradient',
          zones: THERMO_ZONES,
          show_ticks: true,
        },
      },
    ],
  },
  'gauge-vessels': {
    cards: [
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.living_temperature',
          style: 'thermometer',
          min: 10,
          max: 30,
          show_tick_labels: true,
          color_mode: 'gradient',
          zones: THERMO_ZONES,
          target: 22,
          show_limits: true,
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.outside_temperature',
          style: 'thermometer',
          min: -10,
          max: 40,
          show_tick_labels: true,
          color_mode: 'zone',
          zones: [
            { to: 0, color: '#4aa8ff' },
            { to: 25, color: '#3ddc84' },
            { to: 40, color: '#ff5d5d' },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'tank',
          show_tick_labels: true,
          color_mode: 'zone',
          zones: ZONES,
          name: 'Battery',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'input_number.target',
          style: 'tank',
          secondary: 'Water tank',
          elements: { wave: { color: '#4aa8ff' }, glass: { color: '#9ad' } },
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'gauge-rings': {
    cards: [
      {
        cols: 6,
        config: {
          type: G,
          style: 'rings',
          rings: [
            { entity: 'sensor.battery_level', name: 'Battery', icon: 'mdi:battery' },
            { entity: 'sensor.living_humidity', name: 'Humidity' },
            { entity: 'sensor.power_now', name: 'Power', min: 0, max: 3000, color: '#ffb020' },
            { entity: 'sensor.solar_power', name: 'Solar', min: 0, max: 5000, color: '#3ddc84' },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          style: 'rings',
          rings: [
            { entity: 'sensor.battery_level', name: 'Battery' },
            { entity: 'sensor.living_humidity' },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          style: 'rings',
          rings: [{ entity: 'sensor.battery_level', name: 'Charge', icon: 'mdi:flash' }],
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          style: 'rings',
          rings: [
            { entity: 'sensor.battery_level' },
            { entity: 'sensor.unavailable_demo' },
            { entity: 'sensor.missing_one' },
          ],
        },
      },
    ],
  },
  'gauge-edge': {
    cards: [
      { cols: 6, config: { type: G, entity: 'sensor.unavailable_demo', style: 'radial' } },
      { cols: 6, config: { type: G, entity: 'sensor.does_not_exist', style: 'speedometer' } },
      {
        cols: 6,
        config: { type: G, entity: 'sensor.battery_level', style: 'radial', min: 50, max: 50 },
      },
      { cols: 6, config: { type: G, entity: 'sensor.power_now', style: 'half', min: 0, max: 100 } },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'climate.living_room',
          style: 'radial',
          attribute: 'current_temperature',
          min: 10,
          max: 30,
          unit: '°C',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'light.living_room',
          style: 'half',
          attribute: 'brightness',
          min: 0,
          max: 255,
          convert: 'none',
          scale: 0.392,
          unit: '%',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'weather.home',
          style: 'radial',
          value: '{{ attr.humidity }}',
          unit: '%',
          secondary: 'Humidity from the weather',
        },
      },
      {
        cols: 6,
        config: {
          type: G,
          entity: 'person.anna',
          style: 'linear',
          value_map: [
            { state: 'home', value: 100, label: 'Home' },
            { state: 'not_home', value: 0, label: 'Away' },
          ],
        },
      },
      {
        cols: 6,
        config: { type: G, entity: 'sensor.battery_level', style: 'tank', min: 100, max: 0 },
      },
      { cols: 6, config: { type: G, style: 'rings' } },
    ],
  },
};

const S = 'custom:doshy-stat';
const SP = 'custom:doshy-sparkline';
Object.assign(scenarios, {
  'stat-basic': {
    cards: [
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.living_temperature',
          delta: 'previous',
          delta_format: 'both',
          chips: ['min', 'max', 'avg'],
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.power_now',
          layout: 'wide',
          convert: 'w_to_kw',
          decimals: 2,
          delta: 'average',
          delta_good: 'bad',
          secondary: 'Right now',
          thresholds: [
            { value: 0, color: '#3ddc84' },
            { value: 1, color: '#ffb020', icon: 'mdi:flash-alert' },
            { value: 2, color: '#ff5d5d' },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.living_humidity',
          layout: 'horizontal',
          graph: 'line',
          delta: 'previous',
          period: 'week',
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.solar_power',
          layout: 'hero',
          graph: 'bars',
          period: 'day',
          show_extremes: true,
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.battery_level',
          graph: 'none',
          delta: 'none',
          chips: ['avg'],
          thresholds: [
            { value: 0, color: '#ff5d5d' },
            { value: 30, color: '#ffb020' },
            { value: 60, color: '#3ddc84' },
          ],
          threshold_targets: ['value', 'icon'],
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.outside_temperature',
          graph: 'dots',
          period: 'hour',
          elements: { value: { color: 'accent2', font_size: 56 }, line: { color: '#ffb020' } },
        },
      },
    ],
  },
  'stat-edge': {
    cards: [
      {
        cols: 6,
        config: { type: S, entity: 'sensor.unavailable_demo', delta: 'previous', chips: ['min'] },
      },
      { cols: 6, config: { type: S, entity: 'sensor.does_not_exist' } },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'climate.living_room',
          attribute: 'current_temperature',
          unit: '°C',
          graph: 'none',
        },
      },
      { cols: 6, config: { type: S, entity: 'weather.home', graph: 'none' } },
    ],
  },
  'spark-basic': {
    cards: [
      {
        cols: 12,
        config: {
          type: SP,
          entities: [
            'sensor.living_temperature',
            { entity: 'sensor.living_humidity', name: 'Humidity', icon: 'mdi:water-percent' },
            { entity: 'sensor.power_now', color: '#ffb020' },
            { entity: 'sensor.solar_power', color: '#3ddc84', mode: 'bars' },
          ],
          show_extremes: true,
        },
      },
      {
        cols: 12,
        config: {
          type: SP,
          entities: [
            'sensor.living_temperature',
            'sensor.living_humidity',
            'sensor.outside_temperature',
            'sensor.power_now',
            'sensor.solar_power',
            'sensor.co2',
          ],
          variant: 'wall',
          columns: 3,
          period: 'week',
          mode: 'line',
        },
      },
      {
        cols: 6,
        config: {
          type: SP,
          entity: 'sensor.battery_level',
          mode: 'dots',
          period: 'hour',
          graph_height: 90,
        },
      },
      {
        cols: 6,
        config: {
          type: SP,
          entity: 'sensor.power_now',
          mode: 'bars',
          period: 'week',
          zero_base: true,
          convert: 'w_to_kw',
          elements: { bars: { color: 'accent2' } },
        },
      },
    ],
  },
  'spark-edge': {
    cards: [
      {
        cols: 6,
        config: {
          type: SP,
          entities: [
            'sensor.unavailable_demo',
            'sensor.does_not_exist',
            'person.anna',
            'sensor.battery_level',
          ],
        },
      },
      { cols: 6, config: { type: SP } },
    ],
  },
});

const H = 'custom:doshy-histogram';
Object.assign(scenarios, {
  'histogram-basic': {
    cards: [
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.living_temperature',
          period: 'week',
          show_extremes: true,
        },
      },
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.living_humidity',
          period: 'month',
          bin_mode: 'count',
          bin_count: 20,
          show_curve: true,
          show_cumulative: true,
          show_values: true,
        },
      },
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.power_now',
          period: 'week',
          bin_mode: 'width',
          bin_width: 250,
          convert: 'none',
          zones: [
            { to: 500, color: '#3ddc84' },
            { to: 1000, color: '#ffb020' },
            { to: 3000, color: '#ff5d5d' },
          ],
          show_legend: true,
        },
      },
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.outside_temperature',
          period: 'day',
          show_axis: false,
          show_grid: false,
          chart_height: 120,
          elements: { bars: { color: 'accent2', radius: 6, fill: 0.7 }, mean: { color: '#fff' } },
        },
      },
    ],
  },
  'histogram-profile': {
    cards: [
      {
        cols: 6,
        config: { type: H, entity: 'sensor.solar_power', mode: 'day_profile', period: 'week' },
      },
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.power_now',
          mode: 'day_profile',
          period: 'month',
          show_range: true,
          convert: 'w_to_kw',
          elements: { bar_now: { color: '#ffb020' } },
        },
      },
      {
        cols: 12,
        config: {
          type: H,
          entity: 'sensor.living_temperature',
          mode: 'day_profile',
          period: 'day',
          zero_base: false,
          chart_height: 220,
          look: { preset: 'cyber-neon' },
        },
      },
    ],
  },
  'histogram-edge': {
    cards: [
      { cols: 6, config: { type: H, entity: 'sensor.unavailable_demo' } },
      { cols: 6, config: { type: H, entity: 'sensor.does_not_exist', mode: 'day_profile' } },
      { cols: 6, config: { type: H, entity: 'sensor.living_temperature', min: 100, max: 200 } },
      { cols: 6, config: { type: H, entity: 'person.anna' } },
    ],
  },
});

Object.assign(scenarios, {
  'gauge-eco': {
    cards: [
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.battery_level',
          style: 'speedometer',
          performance: 'eco',
          color_mode: 'gradient',
          zone_preset: 'red-green',
        },
      },
      {
        cols: 6,
        config: { type: G, entity: 'sensor.battery_level', style: 'tank', performance: 'eco' },
      },
      {
        cols: 6,
        config: { type: S, entity: 'sensor.power_now', performance: 'eco', delta: 'previous' },
      },
      {
        cols: 6,
        config: {
          type: H,
          entity: 'sensor.living_temperature',
          performance: 'eco',
          period: 'week',
        },
      },
    ],
  },
  'gauge-rules': {
    cards: [
      {
        cols: 6,
        config: {
          type: G,
          entity: 'sensor.power_now',
          style: 'radial',
          min: 0,
          max: 3000,
          rules: [
            { operator: '>', value: 1000, element: 'arc', style: { color: '#ff5d5d', glow: 60 } },
            {
              operator: '>',
              value: 1000,
              element: 'value',
              style: { color: '#ff5d5d', animation: 'pulse' },
            },
          ],
        },
      },
      {
        cols: 6,
        config: {
          type: S,
          entity: 'sensor.power_now',
          rules: [
            {
              operator: '>',
              value: 1000,
              element: 'icon',
              style: { color: '#ff5d5d', animation: 'breathe' },
            },
            { operator: '>', value: 1000, element: 'line', style: { color: '#ff5d5d' } },
          ],
        },
      },
    ],
  },
});
