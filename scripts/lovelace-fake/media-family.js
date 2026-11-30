// Fake entities for the media, weather, people and cover cards (scripts/lovelace-fake/scenarios/media.js): players in every state, weather in every condition, people at home,
// away, in a zone, driving and unknown, covers of every kind and state. Added to the household by fake-hass.js. Never talks to Home Assistant.

const svg = (body) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`)}`;
const grad = (a, b) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>`;
const album = (a, b) =>
  svg(
    `${grad(a, b)}<circle cx="100" cy="100" r="62" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="12"/><circle cx="100" cy="100" r="22" fill="#fff" fill-opacity=".85"/><circle cx="150" cy="48" r="10" fill="#ffd166"/>`,
  );
const portrait = (a, b) =>
  svg(
    `${grad(a, b)}<circle cx="100" cy="80" r="38" fill="#fff" fill-opacity=".88"/><path d="M28 200c4-46 36-66 72-66s68 20 72 66z" fill="#fff" fill-opacity=".88"/>`,
  );

const HOME = { latitude: 44.4268, longitude: 26.1025 };
const FEATURES_PLAYER = 908223; // pause, seek, volume, mute, previous, next, power, source, stop, play, shuffle, sound mode, repeat, grouping
const FEATURES_BASIC = 16385; // play, pause

export function mediaFamilyStates(st) {
  const iso = (ms = 0) => new Date(Date.now() + ms).toISOString();
  const wx = (id, name, state, extra = {}) =>
    st(id, state, {
      friendly_name: name,
      temperature: 17,
      apparent_temperature: 15,
      humidity: 64,
      wind_speed: 14,
      wind_bearing: 240,
      pressure: 1014,
      uv_index: 4,
      visibility: 18,
      temperature_unit: '°C',
      wind_speed_unit: 'km/h',
      pressure_unit: 'hPa',
      precipitation_unit: 'mm',
      visibility_unit: 'km',
      supported_features: 3,
      attribution: 'fake',
      ...extra,
    });
  const cov = (id, name, state, extra = {}) =>
    st(id, state, { friendly_name: name, supported_features: 15, ...extra });
  return [
    st('media_player.lounge', 'playing', {
      friendly_name: 'Lounge speaker',
      media_title: 'Midnight City',
      media_artist: 'M83',
      media_album_name: "Hurry Up, We're Dreaming",
      media_duration: 243,
      media_position: 96,
      media_position_updated_at: iso(),
      volume_level: 0.42,
      is_volume_muted: false,
      shuffle: true,
      repeat: 'all',
      source: 'Spotify',
      source_list: ['Spotify', 'Radio', 'TV', 'Line in', 'Bluetooth'],
      sound_mode: 'Music',
      sound_mode_list: ['Music', 'Movie', 'Night'],
      group_members: ['media_player.lounge', 'media_player.kitchen', 'media_player.hall'],
      app_name: 'Spotify',
      entity_picture: album('#ff5e8a', '#3a1c71'),
      supported_features: FEATURES_PLAYER,
    }),
    st('media_player.bedroom_pod', 'paused', {
      friendly_name: 'Bedroom speaker',
      media_title: 'The long way round: episode 42',
      media_artist: 'Sleepy Science',
      media_album_name: 'Season 4',
      media_duration: 1810,
      media_position: 612,
      media_position_updated_at: iso(-60000),
      volume_level: 0.18,
      is_volume_muted: true,
      shuffle: false,
      repeat: 'off',
      source: 'Podcasts',
      source_list: ['Podcasts', 'Radio'],
      supported_features: FEATURES_PLAYER,
    }),
    st('media_player.kitchen_idle', 'idle', {
      friendly_name: 'Kitchen display',
      source: 'Radio',
      source_list: ['Radio', 'TV'],
      volume_level: 0.3,
      supported_features: FEATURES_PLAYER,
    }),
    st('media_player.tv_off', 'off', {
      friendly_name: 'Living room TV',
      supported_features: FEATURES_PLAYER,
    }),
    st('media_player.basic', 'playing', {
      friendly_name: 'Garden radio',
      media_title: 'Radio Doshy 101.5',
      media_artist: 'Live',
      supported_features: FEATURES_BASIC,
    }),
    wx('weather.sunny', 'Sunny day', 'sunny', {
      temperature: 26,
      apparent_temperature: 27,
      uv_index: 8.4,
    }),
    wx('weather.cloudy', 'Cloudy', 'cloudy', { temperature: 13, uv_index: 1 }),
    wx('weather.rain', 'Rain', 'rainy', {
      temperature: 11,
      humidity: 88,
      uv_index: 0.5,
      wind_speed: 22,
    }),
    wx('weather.snow', 'Snow', 'snowy', {
      temperature: -2,
      apparent_temperature: -6,
      humidity: 92,
      uv_index: 0,
    }),
    wx('weather.storm', 'Storm', 'lightning-rainy', {
      temperature: 19,
      humidity: 90,
      wind_speed: 48,
      wind_bearing: 'SW',
      uv_index: 0,
    }),
    wx('weather.fog', 'Fog', 'fog', { temperature: 6, humidity: 97, visibility: 0.4, uv_index: 0 }),
    wx('weather.night', 'Clear night', 'clear-night', {
      temperature: 9,
      apparent_temperature: 7,
      uv_index: 0,
    }),
    wx('weather.legacy', 'Legacy forecast', 'partlycloudy', {
      supported_features: 0,
      forecast: Array.from({ length: 7 }, (_, i) => ({
        datetime: iso(i * 86400000),
        temperature: 20 + Math.round(5 * Math.cos(i)),
        templow: 11 + (i % 3),
        condition: ['sunny', 'partlycloudy', 'rainy', 'cloudy', 'sunny', 'pouring', 'snowy'][i],
        precipitation_probability: [0, 10, 70, 20, 0, 90, 60][i],
      })),
    }),
    wx('weather.imperial', 'Imperial', 'partlycloudy', {
      temperature: 72,
      apparent_temperature: 70,
      temperature_unit: '°F',
      wind_speed: 9,
      wind_speed_unit: 'mph',
      pressure: 29.9,
      pressure_unit: 'inHg',
      precipitation_unit: 'in',
      visibility: 10,
      visibility_unit: 'mi',
    }),
    st('zone.home', 'zoning', { friendly_name: 'Home', ...HOME, radius: 100 }),
    st('zone.work', 'zoning', {
      friendly_name: 'Work',
      latitude: 44.4378,
      longitude: 26.0969,
      radius: 150,
    }),
    st('device_tracker.elena_phone', 'home', {
      friendly_name: 'Elena phone',
      source_type: 'gps',
      ...HOME,
      battery_level: 82,
    }),
    st('device_tracker.tom_phone', 'not_home', {
      friendly_name: 'Tom phone',
      source_type: 'gps',
      latitude: 44.5182,
      longitude: 26.2111,
      battery_level: 17,
    }),
    st('device_tracker.kid_phone', 'not_home', {
      friendly_name: 'Kid phone',
      source_type: 'gps',
      latitude: 44.4601,
      longitude: 26.0714,
      battery_level: 54,
      speed: 14,
      activity: 'automotive',
    }),
    st('sensor.guest_battery', '64', {
      friendly_name: 'Guest battery',
      unit_of_measurement: '%',
      device_class: 'battery',
    }),
    st('person.elena', 'home', {
      friendly_name: 'Elena',
      entity_picture: portrait('#7c5cff', '#1fd1f9'),
      source: 'device_tracker.elena_phone',
      ...HOME,
    }),
    st('person.tom', 'not_home', {
      friendly_name: 'Tom',
      source: 'device_tracker.tom_phone',
      latitude: 44.5182,
      longitude: 26.2111,
    }),
    st('person.sara', 'Work', {
      friendly_name: 'Sara Ionescu',
      latitude: 44.4378,
      longitude: 26.0969,
      battery_level: 47,
      entity_picture: portrait('#ff8a5c', '#d62976'),
    }),
    st('person.kid', 'not_home', {
      friendly_name: 'Alex',
      source: 'device_tracker.kid_phone',
      latitude: 44.4601,
      longitude: 26.0714,
    }),
    st('person.guest', 'unknown', { friendly_name: 'Guest' }),
    cov('cover.bedroom_blinds', 'Bedroom blinds', 'closing', {
      current_position: 38,
      current_tilt_position: 60,
      supported_features: 255,
      device_class: 'blind',
    }),
    cov('cover.terrace_shutter', 'Terrace shutter', 'closed', {
      current_position: 0,
      device_class: 'shutter',
    }),
    cov('cover.salon_curtain', 'Salon curtain', 'open', {
      current_position: 100,
      device_class: 'curtain',
    }),
    cov('cover.awning', 'Awning', 'open', { current_position: 40, device_class: 'awning' }),
    cov('cover.pergola_shade', 'Pergola shade', 'opening', {
      supported_features: 11,
      device_class: 'shade',
    }),
    cov('cover.big_garage', 'Big garage', 'open', { current_position: 65, device_class: 'garage' }),
    cov('cover.driveway_gate', 'Driveway gate', 'closed', {
      current_position: 0,
      device_class: 'gate',
    }),
  ];
}

export const HOME_LOCATION = HOME;
