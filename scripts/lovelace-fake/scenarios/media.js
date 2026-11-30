// Scenarios of the media family (doshy-media, doshy-weather, doshy-people, doshy-covers): every layout and state. ?s=<name>&w=390&dark=1
const media = (config, cols = 12) => ({ cols, config: { type: 'custom:doshy-media', ...config } });

export const scenarios = {
  'media-full': {
    cards: [
      media({ entity: 'media_player.lounge' }),
      media({ entity: 'media_player.bedroom_pod', show_sound_mode: true }),
    ],
  },
  'media-states': {
    cards: [
      media({ entity: 'media_player.kitchen_idle' }),
      media({ entity: 'media_player.tv_off' }),
      media({ entity: 'media_player.basic' }),
      media({ entity: 'media_player.nope' }),
    ],
  },
  'media-compact': {
    cards: [
      media({ entity: 'media_player.lounge', layout: 'compact' }),
      media({ entity: 'media_player.bedroom_pod', layout: 'compact' }),
      media({ entity: 'media_player.tv_off', layout: 'compact' }),
      media({ entity: 'media_player.lounge', layout: 'mini' }),
      media({ entity: 'media_player.bedroom_pod', layout: 'mini' }),
      media({ entity: 'media_player.kitchen_idle', layout: 'mini' }),
    ],
  },
  'media-styled': {
    cards: [
      media({
        entity: 'media_player.lounge',
        look: { preset: 'cyber-neon' },
        elements: {
          art: { radius: 100, glow: 40 },
          title: { font_size: 22, color: 'accent2' },
          progress: { color: '#ffd166', width: 8, radius: 4 },
          handle: { width: 20, color: '#ffd166', glow: 60 },
          play: { background: '#ffd166', color: '#101010', radius: 18 },
          chips: { radius: 6 },
          chip_active: { background: '#ffd166', color: '#101010' },
        },
      }),
    ],
  },
};

const weather = (config, cols = 12) => ({
  cols,
  config: { type: 'custom:doshy-weather', ...config },
});
const CONDITIONS = ['sunny', 'night', 'cloudy', 'rain', 'snow', 'storm', 'fog'];

Object.assign(scenarios, {
  'weather-full': {
    cards: [
      weather({ entity: 'weather.home' }),
      weather({ entity: 'weather.rain', look: { preset: 'cyber-neon' } }),
    ],
  },
  'weather-orbs': {
    cards: CONDITIONS.map((c) => weather({ entity: `weather.${c}`, layout: 'orb' }, 6)),
  },
  'weather-compact': {
    cards: [
      weather({ entity: 'weather.home', layout: 'compact' }),
      weather({ entity: 'weather.storm', layout: 'compact' }),
      weather({ entity: 'weather.snow', layout: 'compact' }),
    ],
  },
  'weather-forecast': {
    cards: [
      weather({ entity: 'weather.home', layout: 'forecast' }),
      weather({
        entity: 'weather.home',
        layout: 'forecast',
        forecast_type: 'twice_daily',
        show_hourly: false,
      }),
    ],
  },
  'weather-legacy': {
    cards: [
      weather({ entity: 'weather.legacy', layout: 'forecast' }),
      weather({ entity: 'weather.imperial', layout: 'full' }),
      weather({ entity: 'weather.nope' }),
    ],
  },
  'weather-styled': {
    cards: [
      weather({
        entity: 'weather.sunny',
        layout: 'full',
        elements: {
          temp: { color: 'accent2', font_size: 64 },
          orb: { glow: 60 },
          curve_high: { color: '#ff5d8f', width: 4 },
          curve_low: { color: '#5de0ff', dash: '4 4' },
          curve_band: { color: '#ff5d8f', fill: 0.3 },
          day_temp: { font_size: 13, color: 'accent' },
          chips: { radius: 6, background: 'rgb(255 255 255 / .1)' },
        },
      }),
    ],
  },
});

const people = (config, cols = 12) => ({
  cols,
  config: { type: 'custom:doshy-people', ...config },
});
const ALL = ['person.elena', 'person.tom', 'person.sara', 'person.kid', 'person.guest'];

Object.assign(scenarios, {
  'people-row': {
    cards: [
      people({ entities: ALL }),
      people({ entities: ALL, avatar_size: 48, show_name: false, show_status: false }),
    ],
  },
  'people-grid': { cards: [people({ entities: ALL, layout: 'grid' })] },
  'people-list': {
    cards: [
      people({ entities: ALL, layout: 'list' }),
      people({
        entities: ['person.elena', 'person.tom'],
        layout: 'list',
        distance_unit: 'mi',
        sort: 'name',
      }),
    ],
  },
  'people-stack': {
    cards: [
      people({ entities: ALL, layout: 'stack' }),
      people({ entities: ['person.elena', 'person.sara'], layout: 'stack', avatar_size: 72 }),
    ],
  },
  'people-styled': {
    cards: [
      people({
        entities: ['person.elena', 'person.tom'],
        people: [
          { entity: 'person.tom', name: 'Tomas', color: '#ff5d8f', hide_battery: true },
          { entity: 'person.kid', name: 'Alexandru', battery_entity: 'sensor.guest_battery' },
        ],
        color_home: '#00e5ff',
        elements: {
          ring: { width: 6 },
          name: { color: 'accent2', font_weight: 800 },
          battery: { background: '#000' },
          avatar: { glow: 40 },
        },
        rules: [
          {
            entity: 'person.tom',
            operator: '=',
            value: 'not_home',
            element: 'status',
            style: { color: '#ffb020' },
          },
        ],
      }),
    ],
  },
});

const covers = (config, cols = 12) => ({
  cols,
  config: { type: 'custom:doshy-covers', ...config },
});
const ALL_COVERS = [
  'cover.living_blinds',
  'cover.bedroom_blinds',
  'cover.terrace_shutter',
  'cover.salon_curtain',
  'cover.awning',
  'cover.pergola_shade',
  'cover.big_garage',
  'cover.driveway_gate',
];

Object.assign(scenarios, {
  'covers-cards': { cards: [covers({ entities: ALL_COVERS })] },
  'covers-list': { cards: [covers({ entities: ALL_COVERS.slice(0, 6), layout: 'list' })] },
  'covers-compact': { cards: [covers({ entities: ALL_COVERS, layout: 'compact' })] },
  'covers-few': {
    cards: [
      covers({ entities: ['cover.living_blinds'] }, 6),
      covers(
        {
          entities: ['cover.pergola_shade', 'cover.garage'],
          drag: 'horizontal',
          look: { preset: 'cyber-neon' },
        },
        6,
      ),
    ],
  },
  'covers-styled': {
    cards: [
      covers({
        entities: ['cover.living_blinds', 'cover.salon_curtain'],
        covers: [{ entity: 'cover.salon_curtain', name: 'Salon', kind: 'shade', invert: true }],
        elements: {
          shade: { color: '#6c5ce7' },
          sky: { color: '#0b1d3a' },
          frame: { color: '#ffd166', width: 4 },
          btn_open: { color: '#3ddc84' },
          btn_close: { color: '#ff5d5d' },
          name: { font_size: 16 },
        },
      }),
    ],
  },
});

Object.assign(scenarios, {
  'media-eco': {
    cards: [
      media({ entity: 'media_player.lounge', performance: 'eco' }, 6),
      weather({ entity: 'weather.rain', layout: 'orb', performance: 'eco' }, 6),
      people({ entities: ALL, layout: 'row', performance: 'eco' }),
      covers({ entities: ['cover.bedroom_blinds', 'cover.pergola_shade'], performance: 'eco' }),
    ],
  },
  'media-wide': {
    cards: [
      media({ entity: 'media_player.lounge' }, 8),
      weather({ entity: 'weather.home' }, 4),
      people({ entities: ALL, layout: 'grid' }, 6),
      covers({ entities: ALL_COVERS, layout: 'cards' }, 6),
    ],
  },
});
