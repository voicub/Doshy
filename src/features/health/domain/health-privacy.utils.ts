// Who may see health, and when its values are shown. Health is sensitive: it is off on guest links, the wall display and screensaver, and in the mobile dashboards; the Occupancy
// "Counts only" mode hides identities and so health; a kiosk hides the values behind a tap; a person can opt out. Nothing here reads or keeps a value. Pure.
import type { HealthSettings } from './health-settings.model';
import { isReadingEntity, objectOf } from './health-entity.utils';
import { METRICS } from './health-metrics.constants';

/** Where the page is being drawn. Anything not true is false. */
export type HealthContext = {
  /** A read-only guest link (`/view/<token>`). */
  guest?: boolean;
  /** The wall display slideshow or the screensaver. */
  wall?: boolean;
  /** A mobile dashboard page. */
  mobile?: boolean;
  /** The installed app window, `?kiosk=1`, a touch panel on the wall. */
  kiosk?: boolean;
  /** The Occupancy privacy mode is "Counts only". */
  counts?: boolean;
};

/** Health is shown nowhere but the owner's own dashboard, and not while identities are hidden. */
export const healthAllowed = (ctx: HealthContext): boolean =>
  !ctx.guest && !ctx.wall && !ctx.mobile && !ctx.counts;

/** Values show as a dash until tapped: the owner's switch, else on in a kiosk (a screen anybody walking by can read). */
export const valuesHidden = (
  settings: Pick<HealthSettings, 'hideValues'>,
  ctx: HealthContext,
): boolean => settings.hideValues ?? !!ctx.kiosk;

/** The people whose health may show: everybody except those who opted out (default: shown). */
export function visiblePeople<T extends { entity: string }>(
  people: readonly T[],
  settings: Pick<HealthSettings, 'people'>,
): T[] {
  return people.filter((p) => settings.people[p.entity]?.show !== false);
}

/** The text a reading is replaced by while values are hidden. */
export const MASK = '-';
/** What a list (the command palette, an entity picker) says instead of a health reading's value. */
export const HIDDEN_VALUE = 'health data';
export const maskText = (text: string, hidden: boolean): string => (hidden ? MASK : text);

/** Names too common to mean health on their own (a garden water meter, a car's distance): they are left to the Health panel's own matching. */
const GENERIC = ['water', 'distance', 'floors', 'awake', 'asleep', 'workout', 'pulse', 'hydration'];
const HEALTH_NAMES = METRICS.filter((m) => m.group !== 'phone' && m.group !== 'motion')
  .flatMap((m) => m.names)
  .filter((n) => !GENERIC.includes(n));

/**
 * An entity id that is a health reading by its name (steps, heart rate, sleep, weight ...), whoever owns it. Other features that draw a sensor's value
 * (marker tooltips, notices, search results) use it to say nothing: health values appear in the Health panel and the Health card only.
 */
export function isHealthEntity(entityId: string): boolean {
  if (!isReadingEntity(entityId)) return false;
  const base = objectOf(entityId).replace(/_\d{1,2}$/, '');
  return HEALTH_NAMES.some((n) => base === n || base.endsWith(`_${n}`));
}
