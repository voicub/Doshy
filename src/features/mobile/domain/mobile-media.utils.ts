import type { HAState } from '@/features/devices/domain/ha-state.model';

/** Where a track is, in seconds. */
export type MediaClock = { position: number; duration: number; fraction: number };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Playback position now: Home Assistant reports `media_position` as of `media_position_updated_at`, and while playing it keeps advancing. Null without a usable duration. */
export function mediaClock(st: HAState | undefined, nowMs: number): MediaClock | null {
  const a = st?.attributes;
  if (!st || !a || !finite(a.media_duration) || a.media_duration <= 0) return null;
  const at = a.media_position_updated_at ? Date.parse(a.media_position_updated_at) : NaN;
  const base = finite(a.media_position) && a.media_position > 0 ? a.media_position : 0;
  const adv = st.state === 'playing' && Number.isFinite(at) ? Math.max(0, (nowMs - at) / 1000) : 0;
  const position = Math.min(a.media_duration, base + adv);
  return { position, duration: a.media_duration, fraction: position / a.media_duration };
}

/** "3:07", or "1:02:09" for an hour or more. Bad input reads as "0:00". */
export function mmss(seconds: number): string {
  const s = finite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** How often the shown position refreshes: every second with motion, every 5 s without (Eco, Light, reduced motion). */
export const TICK_MS = { animated: 1000, still: 5000 } as const;
