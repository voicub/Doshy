import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// The logic of the now playing card: what a media player can do (the `supported_features` bitmask), what it is doing, where in the track it is right now (position + time since
// Home Assistant wrote it), the album art address, a generated gradient when there is no art, and the small cycles (repeat). Pure.

/** Home Assistant's `MediaPlayerEntityFeature` bits. */
export const MEDIA_FEATURE = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 128,
  TURN_OFF: 256,
  PLAY_MEDIA: 512,
  VOLUME_STEP: 1024,
  SELECT_SOURCE: 2048,
  STOP: 4096,
  PLAY: 16384,
  SHUFFLE_SET: 32768,
  SELECT_SOUND_MODE: 65536,
  REPEAT_SET: 262144,
  GROUPING: 524288,
} as const;

export type MediaCaps = {
  pause: boolean;
  seek: boolean;
  volumeSet: boolean;
  mute: boolean;
  previous: boolean;
  next: boolean;
  turnOn: boolean;
  turnOff: boolean;
  volumeStep: boolean;
  source: boolean;
  stop: boolean;
  play: boolean;
  shuffle: boolean;
  soundMode: boolean;
  repeat: boolean;
  grouping: boolean;
};

const BITS: { [K in keyof MediaCaps]: number } = {
  pause: MEDIA_FEATURE.PAUSE,
  seek: MEDIA_FEATURE.SEEK,
  volumeSet: MEDIA_FEATURE.VOLUME_SET,
  mute: MEDIA_FEATURE.VOLUME_MUTE,
  previous: MEDIA_FEATURE.PREVIOUS_TRACK,
  next: MEDIA_FEATURE.NEXT_TRACK,
  turnOn: MEDIA_FEATURE.TURN_ON,
  turnOff: MEDIA_FEATURE.TURN_OFF,
  volumeStep: MEDIA_FEATURE.VOLUME_STEP,
  source: MEDIA_FEATURE.SELECT_SOURCE,
  stop: MEDIA_FEATURE.STOP,
  play: MEDIA_FEATURE.PLAY,
  shuffle: MEDIA_FEATURE.SHUFFLE_SET,
  soundMode: MEDIA_FEATURE.SELECT_SOUND_MODE,
  repeat: MEDIA_FEATURE.REPEAT_SET,
  grouping: MEDIA_FEATURE.GROUPING,
};

/** What the player supports. A missing or non numeric bitmask means "unknown": everything is offered (the service call fails harmlessly on a player that cannot). */
export function mediaCaps(features: unknown): MediaCaps {
  const known = typeof features === 'number' && Number.isFinite(features);
  const out = {} as MediaCaps;
  for (const k of Object.keys(BITS) as (keyof MediaCaps)[])
    out[k] = known ? (Math.trunc(features) & BITS[k]) !== 0 : true;
  return out;
}

export type PlayerPhase = 'playing' | 'paused' | 'idle' | 'off' | 'unavailable';

/** `buffering` counts as playing (the track is loaded and the clock is running as far as the card can tell); `on`, `idle` and `standby` are awake with nothing to show. */
export function phaseOf(st: HassEntity | undefined): PlayerPhase {
  switch (st?.state) {
    case 'playing':
    case 'buffering':
      return 'playing';
    case 'paused':
      return 'paused';
    case 'idle':
    case 'on':
    case 'standby':
      return 'idle';
    case 'off':
      return 'off';
    default:
      return 'unavailable';
  }
}

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : null;
const text = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';

export type TrackInfo = {
  title: string;
  artist: string;
  album: string;
  duration: number | null;
  position: number | null;
  updatedAt: number | null;
  app: string;
};

/** The track of a player's attributes: text trimmed, numbers finite or null, the position time as ms. */
export function trackOf(st: HassEntity | undefined): TrackInfo {
  const a = st?.attributes ?? {};
  const upd =
    typeof a.media_position_updated_at === 'string' ||
    typeof a.media_position_updated_at === 'number'
      ? Date.parse(String(a.media_position_updated_at))
      : NaN;
  const duration = num(a.media_duration);
  return {
    title: text(a.media_title) || text(a.media_channel),
    artist: text(a.media_artist) || text(a.media_series_title),
    album: text(a.media_album_name),
    duration: duration !== null && duration > 0 ? duration : null,
    position: num(a.media_position),
    updatedAt: Number.isFinite(upd) ? upd : null,
    app: text(a.app_name),
  };
}

/**
 * Where in the track the player is at `now` (ms): the position Home Assistant reported plus the time since it wrote it, while playing. Clamped to the track; never moves
 * backwards when the browser clock is behind the server's. Null when the player reports no position.
 */
export function livePosition(
  t: Pick<TrackInfo, 'position' | 'updatedAt' | 'duration'>,
  phase: PlayerPhase,
  now: number,
): number | null {
  if (t.position === null) return null;
  const since =
    phase === 'playing' && t.updatedAt !== null ? Math.max(0, (now - t.updatedAt) / 1000) : 0;
  const end = t.duration ?? Number.POSITIVE_INFINITY;
  return clamp(t.position + since, 0, end);
}

/** 0..1 along the track; 0 with no usable duration. */
export const progressFraction = (position: number | null, duration: number | null): number =>
  position === null || !duration || duration <= 0 ? 0 : clamp(position / duration, 0, 1);

/** `3:07`, `1:02:09`; empty for a missing or negative time. */
export function clockText(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The second to seek to for a fraction of the track (whole seconds). */
export const seekTarget = (fraction: number, duration: number): number =>
  Math.round(clamp(fraction, 0, 1) * Math.max(0, duration));

const IMAGE_DATA = /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i;

/** An image address safe to put in an `img`: a same origin path (`/api/media_player_proxy/...`), http(s), or an image data address. Never `javascript:` and the like. */
export function safeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > 4000) return null;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return IMAGE_DATA.test(s) ? s : null;
}

/** The album art of a player: the local proxy copy when Home Assistant has one, else the picture it reports. */
export const artUrlOf = (st: HassEntity | undefined): string | null =>
  safeImageUrl(st?.attributes.entity_picture_local) ?? safeImageUrl(st?.attributes.entity_picture);

const hash = (s: string): number =>
  [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** A pleasant, stable gradient from any text (the artwork stand in), and the bright tint of its first colour. */
export function artGradient(seed: string): { css: string; tint: string } {
  const h = hash(seed || 'doshy');
  const h1 = h % 360;
  const h2 = (h1 + 40 + ((h >>> 9) % 70)) % 360;
  return {
    css: `linear-gradient(135deg, hsl(${h1} 62% 42%), hsl(${h2} 68% 24%))`,
    tint: `hsl(${h1} 78% 62%)`,
  };
}

export type RepeatMode = 'off' | 'all' | 'one';
export const REPEAT_CYCLE: readonly RepeatMode[] = ['off', 'all', 'one'];
export const repeatOf = (v: unknown): RepeatMode => (v === 'all' || v === 'one' ? v : 'off');
export const nextRepeat = (v: unknown): RepeatMode =>
  REPEAT_CYCLE[(REPEAT_CYCLE.indexOf(repeatOf(v)) + 1) % REPEAT_CYCLE.length];

/** A text list attribute (`source_list`, `sound_mode_list`) as clean strings, at most `max`, with the current one always included. */
export function choiceList(
  raw: unknown,
  current: unknown,
  max: number,
): { list: string[]; current: string } {
  const all = Array.isArray(raw) ? raw.map(text).filter(Boolean) : [];
  const cur = text(current);
  const list = [...new Set(all)].slice(0, Math.max(0, max));
  if (cur && !list.includes(cur) && all.includes(cur)) list[list.length - 1] = cur;
  return { list, current: cur };
}

/** How many players are grouped with this one (itself included); 0 when it is alone. */
export function groupSize(st: HassEntity | undefined): number {
  const m = st?.attributes.group_members;
  return Array.isArray(m) && m.length > 1 ? m.length : 0;
}

/** The volume 0..1 of a player, or null when it reports none. */
export function volumeOf(st: HassEntity | undefined): number | null {
  const v = num(st?.attributes.volume_level);
  return v === null ? null : clamp(v, 0, 1);
}
