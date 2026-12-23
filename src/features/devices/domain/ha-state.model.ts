// The shape of one Home Assistant entity as the dashboard reads it. The server drops every attribute the dashboard does not know (ha-attributes.utils.ts).
export type HAState = {
  entity_id: string;
  state: string;
  attributes: {
    friendly_name?: string;
    unit_of_measurement?: string;
    temperature_unit?: string;
    rgb_color?: [number, number, number];
    brightness?: number; // 0-255
    color_temp_kelvin?: number;
    color_temp?: number; // mireds (older integrations)
    effect?: string; // light effect: WLED, ESPHome
    current_temperature?: number;
    // sun.sun, weather.*, zone.home
    elevation?: number;
    azimuth?: number;
    latitude?: number;
    longitude?: number;
    gps_accuracy?: number; // person.*: how far off the position may be, in metres (Map)
    device_trackers?: string[]; // person.*: the trackers that locate the person (health sensors follow the phone: src/features/health/domain/health-discovery.utils.ts)
    temperature?: number;
    humidity?: number;
    wind_speed?: number; // km/h
    wind_bearing?: number;
    cloud_coverage?: number;
    apparent_temperature?: number; // weather.*: "feels like", in `temperature_unit`
    dew_point?: number;
    uv_index?: number;
    visibility?: number; // in `visibility_unit`
    visibility_unit?: string;
    wind_gust_speed?: number;
    wind_speed_unit?: string;
    precipitation_unit?: string;
    pressure?: number; // weather.*: air pressure in `pressure_unit` (src/features/appliances/domain/pressure.utils.ts)
    pressure_unit?: string;
    // light
    supported_color_modes?: string[];
    min_color_temp_kelvin?: number;
    max_color_temp_kelvin?: number;
    hs_color?: [number, number];
    // media_player
    volume_level?: number;
    media_title?: string;
    media_artist?: string;
    source?: string;
    source_list?: string[];
    entity_picture?: string; // server-relative path: load it through mediaImageUrl(), never directly
    media_series_title?: string;
    media_season?: string | number;
    media_episode?: string | number;
    media_duration?: number; // seconds
    media_position?: number; // seconds, as of media_position_updated_at
    media_position_updated_at?: string;
    media_content_type?: string;
    app_name?: string;
    is_volume_muted?: boolean;
    shuffle?: boolean;
    repeat?: string;
    supported_features?: number; // media_player bitmask, see src/features/devices/domain/media.utils.ts
    sound_mode?: string;
    sound_mode_list?: string[];
    group_members?: string[];
    media_album_name?: string;
    // remote
    activity_list?: string[];
    current_activity?: string;
    percentage?: number; // fan
    current_position?: number; // cover
    // climate / humidifier
    hvac_action?: string;
    hvac_modes?: string[];
    preset_mode?: string;
    preset_modes?: string[];
    target_temp_step?: number;
    min_temp?: number;
    max_temp?: number;
    current_humidity?: number;
    min_humidity?: number;
    max_humidity?: number;
    device_class?: string;
    icon?: string; // `mdi:name` only (the server drops any other icon set), see src/features/mdi-icons/domain/mdi-auto.utils.ts
    // vacuum (some integrations report where the robot is: `x`/`y`, or a `position` object / pair), camera
    x?: number;
    y?: number;
    position?: { x: number; y: number } | [number, number];
    battery_level?: number;
    // mmWave presence sensors that list where they see people (sensor coordinates, see src/features/occupancy/domain/occupancy-field.utils.ts)
    targets?: { x: number; y: number }[];
    target_count?: number;
    status?: string;
    fan_speed?: string;
    // update.*
    title?: string;
    installed_version?: string;
    latest_version?: string;
    release_url?: string;
    release_summary?: string;
    in_progress?: boolean | number;
    update_percentage?: number;
    skipped_version?: string;
    // select.* (WashData's cycle program): the choices it offers
    options?: string[];
    // device_tracker of a network integration (UniFi, OpenWrt, Fritz): the access point a client is attached to, and an access point's own address (src/features/utilities-layers/domain/network.utils.ts `clientsOf`)
    mac?: string;
    ap_mac?: string;
    connected_to?: string;
  };
  last_changed?: string;
  last_updated?: string;
  last_reported?: string;
};

export const TOGGLEABLE = [
  'light',
  'switch',
  'input_boolean',
  'fan',
  'cover',
  'media_player',
  'automation',
  'humidifier',
  'climate',
  'vacuum',
  'remote',
  'water_heater',
];
const ACTIVE_STATES = [
  'on',
  'playing',
  'heat',
  'cool',
  'heat_cool',
  'auto',
  'dry',
  'fan_only',
  'open',
  'cleaning',
  'buffering',
];
/** A toggleable appliance that is currently running (switch on, speaker playing, climate heating, ...). */
export const isActive = (st?: HAState) =>
  !!st && TOGGLEABLE.includes(domainOf(st.entity_id)) && ACTIVE_STATES.includes(st.state);
/** A door / window contact reading "open": a binary_sensor that is on, or a cover that is open / opening. Accepts a state object or its raw state string. */
export const isOpenState = (st?: HAState | string) => {
  const s = typeof st === 'string' ? st : st?.state;
  return s === 'on' || s === 'open' || s === 'opening';
};
export const domainOf = (entityId: string) => entityId.split('.')[0];

/** A service call as `callService` sends it: what `ha-service-call.utils.ts` validates on the server. */
export type ServiceCall = {
  domain: string;
  service: string;
  entity_id?: string;
  data?: Record<string, unknown>;
};
