const quickItems = [
  { entity: 'light.living_room' },
  { entity: 'light.kitchen', name: 'Kitchen' },
  { entity: 'light.bedroom', icon: 'mdi:bed' },
  { entity: 'switch.coffee', color: '#ff9d3d', state: 'Brew' },
  { entity: 'scene.movie', icon: 'mdi:movie-open' },
  { entity: 'script.goodnight', confirm: true, name: 'Goodnight', icon: 'mdi:weather-night' },
  { entity: 'cover.garage', hold_action: { action: 'more-info' } },
  {
    tap_action: {
      action: 'perform-action',
      perform_action: 'light.turn_off',
      target: { entity_id: 'all' },
    },
    name: 'All off',
    icon: 'mdi:lightbulb-off',
  },
];

const quick = {
  'quick-grid': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-quick', name: 'Quick actions', items: quickItems },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-quick',
          columns: 4,
          items: quickItems.slice(0, 4),
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-quick',
          columns: 2,
          items: quickItems.slice(0, 4),
          performance: 'eco',
        },
      },
    ],
  },
  'quick-layouts': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-quick', layout: 'rail', name: 'Rail', items: quickItems },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-quick', layout: 'pills', name: 'Pills', items: quickItems },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-quick',
          layout: 'pills',
          show_state: false,
          items: quickItems.slice(0, 5),
          elements: { tile: { radius: 10 }, icon_bg: { glow: 40 } },
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'quick-actions': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-quick',
          haptic: true,
          items: [
            { entity: 'light.bedroom' },
            {
              entity: 'switch.coffee',
              tap_action: { action: 'more-info' },
              hold_action: { action: 'toggle' },
            },
            { entity: 'lock.front', confirm: true },
            {
              entity: 'light.hall',
              double_tap_action: {
                action: 'perform-action',
                perform_action: 'light.turn_off',
                target: { entity_id: 'light.hall' },
              },
            },
          ],
        },
      },
    ],
  },
  'quick-rules': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-quick',
          items: quickItems.slice(0, 3),
          rules: [
            {
              entity: 'light.kitchen',
              operator: '=',
              value: 'on',
              element: 'tile',
              style: { border: 2, border_color: '#7cf', animation: 'breathe' },
            },
          ],
        },
      },
      { cols: 12, config: { type: 'custom:doshy-quick', items: [], name: 'Empty' } },
    ],
  },
};

const tickerRules = [
  {
    entity: 'sensor.living_temperature',
    operator: '>',
    value: 19,
    message: 'Living room is warm: {{ state }}{{ unit }}',
    severity: 'warning',
  },
  {
    entity: 'sensor.co2',
    operator: '>',
    value: 1000,
    message: 'CO2 high: {{ state }} ppm',
    severity: 'critical',
  },
  {
    entity: 'lock.front',
    operator: '=',
    value: 'unlocked',
    message: 'Front door is unlocked',
    severity: 'critical',
  },
];
const tickerWatch = [
  'sensor.unavailable_demo',
  'sensor.door_sensor_battery',
  'sensor.garden_sensor_battery',
  'binary_sensor.kitchen_window',
  'binary_sensor.back_door',
  'person.mark',
  'binary_sensor.front_door',
];
const tickerNotes = [
  { text: 'Bins go out tonight', severity: 'info', icon: 'mdi:trash-can' },
  {
    text: 'Boiler service on {{ states("sensor.living_temperature") }} degrees day',
    severity: 'warning',
    entity: 'climate.living_room',
  },
];

const ticker = {
  'ticker-list': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          name: 'Alerts',
          icon: 'mdi:bell-alert',
          alerts: tickerRules,
          entities: tickerWatch,
          notes: tickerNotes,
          open_minutes: 10,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          name: 'Severity first',
          sort: 'severity',
          max_items: 3,
          entities: tickerWatch,
          alerts: tickerRules,
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          name: 'Quiet house',
          notifications: false,
          entities: ['sensor.living_humidity'],
          performance: 'eco',
        },
      },
    ],
  },
  'ticker-rotate': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          mode: 'rotate',
          rotate_seconds: 3,
          entities: tickerWatch,
          alerts: tickerRules,
          notes: tickerNotes,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          mode: 'rotate',
          name: 'Eco',
          performance: 'eco',
          entities: tickerWatch,
          alerts: tickerRules,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          mode: 'rotate',
          notifications: false,
          entities: ['sensor.living_humidity'],
          all_clear_text: 'Nothing to worry about',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          mode: 'rotate',
          notifications: false,
          notes: [
            {
              text: 'A very long note that will not fit on one line of a phone screen so it has to scroll slowly sideways',
              severity: 'warning',
            },
          ],
        },
      },
    ],
  },
  'ticker-styled': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-ticker',
          name: 'Styled',
          entities: tickerWatch,
          notes: tickerNotes,
          elements: {
            item: { radius: 20 },
            message: { font_weight: 800 },
            critical: { color: '#ff2d95', icon: 'mdi:fire-alert' },
            badge: { background: '#222', color: '#ff2d95' },
            dismiss: { visible: false },
          },
        },
      },
    ],
  },
};

const clock = {
  'clock-digital': {
    cards: [
      {
        cols: 12,
        rows: 5,
        config: { type: 'custom:doshy-clock', show_sun: true, weather: 'weather.home' },
      },
      {
        cols: 12,
        rows: 6,
        config: {
          type: 'custom:doshy-clock',
          show_seconds: true,
          format: '12h',
          time_zone: 'America/New_York',
          user_name: 'Anna',
          zones: [
            { label: 'Bucharest', time_zone: 'Europe/Bucharest' },
            { label: 'Tokyo', time_zone: 'Asia/Tokyo' },
          ],
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 12,
        rows: 2,
        config: {
          type: 'custom:doshy-clock',
          show_greeting: false,
          show_date: false,
          date_format: 'ddd D MMM',
          elements: { time: { font_weight: 200, color: 'accent' } },
          performance: 'eco',
        },
      },
    ],
  },
  'clock-analog': {
    cards: [
      {
        cols: 12,
        rows: 5,
        config: {
          type: 'custom:doshy-clock',
          variant: 'analog',
          show_seconds: true,
          show_sun: true,
        },
      },
      {
        cols: 6,
        rows: 4,
        config: {
          type: 'custom:doshy-clock',
          variant: 'analog',
          numerals: false,
          show_greeting: false,
          elements: {
            hour_hand: { color: 'accent', width: 6 },
            face: { fill: 0.12 },
            second_hand: { color: '#ff4d6d' },
          },
        },
      },
      {
        cols: 6,
        rows: 4,
        config: {
          type: 'custom:doshy-clock',
          variant: 'analog',
          time_zone: 'Asia/Tokyo',
          show_date: false,
          performance: 'eco',
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'clock-flip': {
    cards: [
      {
        cols: 12,
        rows: 3,
        config: { type: 'custom:doshy-clock', variant: 'flip', show_seconds: true },
      },
      {
        cols: 12,
        rows: 3,
        config: {
          type: 'custom:doshy-clock',
          variant: 'flip',
          format: '12h',
          greeting_morning: 'Rise and shine',
          greeting_afternoon: 'Hello',
          greeting_evening: 'Evening',
          user_name: '-',
          elements: { flip: { radius: 14, background: '#222' } },
        },
      },
    ],
  },
};

const hero = {
  'hero-default': {
    cards: [
      {
        cols: 12,
        rows: 4,
        config: {
          type: 'custom:doshy-hero',
          person: 'person.anna',
          toggles: [
            { entity: 'light.living_room', name: 'Living' },
            { entity: 'switch.coffee', name: 'Coffee', icon: 'mdi:coffee' },
            { entity: 'scene.movie', name: 'Movie', icon: 'mdi:movie-open' },
          ],
        },
      },
      {
        cols: 12,
        rows: 3,
        config: {
          type: 'custom:doshy-hero',
          user_name: 'Mark',
          subtitle: '{{ lights_on }} of {{ lights_total }} lights on, {{ doors_open }} doors open',
          chips: ['lights', 'doors', 'alarm'],
          look: { preset: 'cyber-neon' },
        },
      },
      {
        cols: 12,
        rows: 3,
        config: {
          type: 'custom:doshy-hero',
          greeting: 'Welcome home',
          background: 'look',
          performance: 'eco',
          elements: {
            chip: { background: 'rgba(0,0,0,.25)' },
            name: { font_family: 'serif' },
            alarm: { visible: false },
          },
        },
      },
    ],
  },
  'hero-zero': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-hero' } },
      {
        cols: 12,
        config: { type: 'custom:doshy-hero', background: 'look', chips: [], subtitle: '' },
      },
    ],
  },
};

const wall = [
  {
    entity: 'sensor.living_temperature',
    name: 'Living room',
    warn_above: 24,
    alert_above: 28,
    warn_below: 18,
  },
  { entity: 'sensor.living_humidity', warn_above: 60, decimals: 0 },
  { entity: 'sensor.power_now', warn_above: 1000, alert_above: 3000 },
  { entity: 'sensor.solar_power', color: '#ffc857' },
  { entity: 'sensor.co2', warn_above: 600, alert_above: 1000 },
  {
    entity: 'sensor.battery_level',
    name: 'Battery',
    alert_below: 20,
    warn_below: 50,
    color: '#3ecf8e',
  },
  { entity: 'sensor.energy_total', sparkline: false },
  { entity: 'sensor.unavailable_demo' },
];
const sensors = {
  'sensors-tiles': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-sensors', name: 'Home', entities: wall } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-sensors',
          columns: 2,
          entities: wall.slice(0, 4),
          look: { preset: 'cyber-neon' },
          performance: 'eco',
        },
      },
    ],
  },
  'sensors-layouts': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-sensors',
          layout: 'list',
          name: 'List',
          entities: wall.slice(0, 6),
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-sensors', layout: 'chips', name: 'Chips', entities: wall },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-sensors',
          sparkline: false,
          trend: false,
          show_name: false,
          entities: wall.slice(0, 3),
          elements: { value: { font_weight: 300 }, tile: { radius: 24 } },
        },
      },
    ],
  },
};

const plan = {
  width: 1000,
  height: 640,
  rooms: [
    {
      name: 'Living room',
      rect: [0, 0, 560, 400],
      temperature: 'sensor.living_temperature',
      occupancy: 'binary_sensor.hall_motion',
    },
    { name: 'Kitchen', rect: [560, 0, 440, 300], temperature: 'sensor.co2' },
    {
      name: 'Bedroom',
      points: [
        [560, 300],
        [1000, 300],
        [1000, 640],
        [700, 640],
        [700, 460],
        [560, 460],
      ],
      temperature: 'sensor.outside_temperature',
    },
    {
      name: 'Hall',
      points: [
        [0, 400],
        [560, 400],
        [560, 640],
        [0, 640],
      ],
    },
  ],
  devices: [
    { entity: 'light.living_room', x: 280, y: 200 },
    { entity: 'light.kitchen', x: 780, y: 150 },
    { entity: 'light.bedroom', x: 850, y: 470 },
    { entity: 'light.hall', x: 280, y: 520 },
    { entity: 'binary_sensor.front_door', x: 40, y: 520 },
    { entity: 'binary_sensor.kitchen_window', x: 990, y: 120, name: 'Kitchen window' },
    { entity: 'sensor.living_temperature', x: 420, y: 310 },
    { entity: 'switch.coffee', x: 640, y: 60, icon: 'mdi:coffee' },
    { entity: 'cover.garage', x: 480, y: 600 },
    { entity: 'sensor.unavailable_demo', x: 120, y: 300 },
  ],
};
const floorplan = {
  'floorplan-main': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-floorplan', name: 'Ground floor', plan } },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-floorplan',
          tint: 'occupancy',
          show_labels: false,
          zoom: false,
          plan,
          look: { preset: 'cyber-neon' },
          performance: 'eco',
        },
      },
    ],
  },
  'floorplan-bad': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-floorplan',
          plan: {
            width: 100,
            height: 100,
            rooms: [{ name: 'A' }],
            devices: [{ entity: 'light', x: 1, y: 1 }],
          },
        },
      },
      { cols: 12, config: { type: 'custom:doshy-floorplan' } },
    ],
  },
};

export const scenarios = { ...quick, ...ticker, ...clock, ...hero, ...sensors, ...floorplan };
