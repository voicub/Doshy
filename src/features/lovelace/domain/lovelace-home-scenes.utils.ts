import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';
import {
  attrText,
  domainOf,
  isGone,
  nameOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  compareNames,
  stableSort,
  type RowConfig,
} from '@/features/lovelace/domain/lovelace-home-rows.utils';

// What the Scenes card computes: a colour for every poster from its name, which scene is active, when something last ran, the order of the posters. Pure.

export const SCENE_DOMAINS = ['scene', 'script', 'automation', 'button', 'input_button'] as const;
export const ACTIVE_MINUTES_DEFAULT = 10;

/** A hue 0..359 from any text (the same text always gives the same hue; names that differ a little differ a lot). */
export function posterHue(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((h >>> 0) % 360) + 360) % 360;
}

export type PosterColors = { from: string; to: string; glow: string };

/** The two colours of a poster gradient and the glow colour for a hue (hsl strings: saturated, readable under white text). */
export function posterColors(hue: number): PosterColors {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  return {
    from: `hsl(${h} 72% 54%)`,
    to: `hsl(${(h + 42) % 360} 70% 36%)`,
    glow: `hsl(${h} 85% 58%)`,
  };
}

/** When a scene, button or script last ran, in ms: a scene and a button keep it as their state, a script and an automation as `last_triggered`. Null when never or unknown. */
export function lastActivated(st: HassEntity | undefined): number | null {
  if (!st) return null;
  const domain = domainOf(st.entity_id);
  const stateIsTime = domain === 'scene' || domain === 'button' || domain === 'input_button';
  if (stateIsTime && isGone(st)) return null;
  const raw = stateIsTime ? st.state : attrText(st, 'last_triggered');
  if (!raw) return null;
  const t = parseDateText(raw);
  return Number.isFinite(t) ? t : null;
}

/**
 * Is it the active one? A script that is running is. Home Assistant does not remember which scene is applied, only when it ran: a scene (or button, or automation) that ran within
 * `minutes` is shown as active; 0 turns that off.
 */
export function isActive(st: HassEntity | undefined, now: number, minutes: number): boolean {
  if (!st || isGone(st)) return false;
  if (domainOf(st.entity_id) === 'script' && st.state === 'on') return true;
  if (!(minutes > 0)) return false;
  const t = lastActivated(st);
  return t !== null && t <= now + 5000 && now - t <= minutes * 60_000;
}

const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** `just now`, `5 minutes ago`, `3 hours ago`, `2 days ago` in the language; empty for a missing time. */
export function sinceText(at: number | null, now: number, locale?: string): string {
  if (at === null) return '';
  const diff = Math.max(0, now - at);
  if (diff < 45_000) return 'just now';
  let fmt: Intl.RelativeTimeFormat;
  try {
    fmt = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style: 'long' });
  } catch {
    fmt = new Intl.RelativeTimeFormat('en', { numeric: 'always', style: 'long' });
  }
  for (const [unit, ms] of UNITS) if (diff >= ms) return fmt.format(-Math.floor(diff / ms), unit);
  return fmt.format(-1, 'minute');
}

export const SCENE_SORTS = ['none', 'name', 'recent'] as const;
export type SceneSort = (typeof SCENE_SORTS)[number];

/** Posters as configured, by name, or the most recently run first (never run last). The sort is stable. */
export function sortScenes(
  rows: readonly RowConfig[],
  states: HassStates,
  mode: SceneSort | undefined,
): RowConfig[] {
  const label = (r: RowConfig): string => r.name ?? nameOf(states[r.entity], r.entity);
  if (mode === 'name') return stableSort(rows, (a, b) => compareNames(label(a), label(b)));
  if (mode === 'recent')
    return stableSort(
      rows,
      (a, b) => (lastActivated(states[b.entity]) ?? -1) - (lastActivated(states[a.entity]) ?? -1),
    );
  return [...rows];
}

/** The icon of a poster when neither the row nor the entity gives one. */
export const POSTER_ICONS: Record<string, string> = {
  scene: 'mdi:palette',
  script: 'mdi:script-text',
  automation: 'mdi:robot',
  button: 'mdi:gesture-tap-button',
  input_button: 'mdi:gesture-tap-button',
};
export const posterIcon = (entity: string): string =>
  POSTER_ICONS[domainOf(entity)] ?? 'mdi:play-circle';
