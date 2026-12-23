// What GET /api/ha/states sends: Home Assistant's entity list cut down to the attributes the dashboard renders.
// The browser polls every few seconds; the gateway (data/ha-states.gateway.ts) serialises the list once with an ETag, so an unchanged list costs a 304.
import { isRecord } from '@/core/utils/guards.utils';
import { cleanAttribute } from './ha-attributes.utils';

// 1000+ entities: forward only the attributes the dashboard renders.
const KEEP = [
  'friendly_name',
  'unit_of_measurement',
  'rgb_color',
  'brightness',
  'color_temp_kelvin',
  'color_temp',
  'effect',
  'current_temperature',
  'elevation',
  'azimuth',
  'latitude',
  'longitude',
  'temperature',
  'humidity',
  'wind_speed',
  'wind_bearing',
  'cloud_coverage', // sun.sun, weather.*, zone.home
  'supported_color_modes',
  'min_color_temp_kelvin',
  'max_color_temp_kelvin',
  'hs_color',
  'volume_level',
  'media_title',
  'media_artist',
  'source',
  'percentage',
  'current_position', // light, media_player, fan, cover
  'hvac_action',
  'hvac_modes',
  'preset_mode',
  'preset_modes',
  'target_temp_step',
  'min_temp',
  'max_temp',
  'current_humidity',
  'min_humidity',
  'max_humidity',
  'device_class',
  'icon', // climate, humidifier, binary_sensor; `icon`: src/features/mdi-icons/domain/mdi-auto.utils.ts
];

// Now-playing details only matter for players and remotes; keeping them off the other 1000+ entities keeps the payload small.
const MEDIA_KEEP = [
  'entity_picture',
  'media_series_title',
  'media_season',
  'media_episode',
  'media_duration',
  'media_position',
  'media_position_updated_at',
  'media_content_type',
  'app_name',
  'source_list',
  'is_volume_muted',
  'shuffle',
  'repeat',
  'activity_list',
  'current_activity',
  'supported_features',
  'sound_mode',
  'sound_mode_list',
  'group_members',
  'media_album_name',
];

// A robot vacuum may report where it is; the 3D scene drives the robot from it when it does.
const VACUUM_KEEP = ['x', 'y', 'position', 'battery_level', 'status', 'fan_speed'];

// update.* entities feed the Updates panel (53 of them here, so only these keys).
const UPDATE_KEEP = [
  'title',
  'installed_version',
  'latest_version',
  'release_url',
  'release_summary',
  'in_progress',
  'update_percentage',
  'skipped_version',
  'entity_picture',
];

// WashData's program picker (select.<name>_cycle_program) lists its choices; no other select needs them.
const SELECT_KEEP = ['options'];

// Each list is built once (the same for every entity of its kind), not once per entity per request.
const WITH_MEDIA = [...KEEP, ...MEDIA_KEEP];
const WITH_VACUUM = [...KEEP, ...VACUUM_KEEP];
const WITH_UPDATE = [...KEEP, ...UPDATE_KEEP];
const WITH_SELECT = [...KEEP, ...SELECT_KEEP];
const WITH_PERSON = [...KEEP, 'gps_accuracy', 'device_trackers']; // the Map draws the circle a position may be off by; health follows the person's phone

/** The attributes worth forwarding for this entity. */
export function keepFor(entityId: string): readonly string[] {
  switch (entityId.slice(0, entityId.indexOf('.'))) {
    case 'media_player':
    case 'remote':
      return WITH_MEDIA;
    case 'vacuum':
      return WITH_VACUUM;
    case 'update':
      return WITH_UPDATE;
    case 'person':
      return WITH_PERSON;
    case 'select':
      return /^select\..+_cycle_program$/.test(entityId) ? WITH_SELECT : KEEP;
    default:
      return KEEP;
  }
}

type ShapedState = {
  entity_id: string;
  state: string;
  last_changed?: string;
  attributes: Record<string, unknown>;
};

/** Home Assistant's `/api/states` list reduced to what the dashboard needs, each attribute checked against the type the dashboard expects (src/features/devices/domain/ha-attributes.utils.ts).
 *  An entry without a text id and state is skipped. Throws when it is not a list. */
export function shapeStates(all: unknown): ShapedState[] {
  if (!Array.isArray(all)) throw new Error('Home Assistant sent something unexpected');
  return all.flatMap((e: unknown) => {
    if (!isRecord(e) || typeof e.entity_id !== 'string' || typeof e.state !== 'string') return [];
    const attributes = isRecord(e.attributes) ? e.attributes : {};
    const kept: Record<string, unknown> = {};
    for (const k of keepFor(e.entity_id)) {
      const v = cleanAttribute(k, attributes[k]);
      if (v !== undefined) kept[k] = v;
    }
    return [
      {
        entity_id: e.entity_id,
        state: e.state,
        last_changed: typeof e.last_changed === 'string' ? e.last_changed : undefined,
        attributes: kept,
      },
    ];
  });
}

/** Does an `If-None-Match` header name this ETag? (The header may list several, or be `*`.) */
export const etagMatches = (header: string | null, etag: string): boolean =>
  !!header &&
  (header.trim() === '*' || header.split(',').some((t) => t.trim().replace(/^W\//, '') === etag));
