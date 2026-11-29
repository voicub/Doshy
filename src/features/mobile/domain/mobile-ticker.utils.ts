import { deriveAlerts, type Alert } from '@/features/alerts/domain/alerts.utils';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { Anomaly } from '@/features/anomaly/domain/anomaly.model';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';

// The Ticker card (docs/mobile.md): what needs attention, from the home alerts (leaks, smoke, doors left open...), Home Assistant's notifications and the
// unusual readings the home health scan found, most serious first. Pure: the card only draws the list.

export type TickerSeverity = 'critical' | 'warning' | 'info';
export type TickerSource = 'alert' | 'note' | 'anomaly';
export type TickerItem = {
  id: string;
  source: TickerSource;
  severity: TickerSeverity;
  title: string;
  text: string;
  /** ms since 1970 */
  since: number;
  /** the device to open on tap */
  entity?: string;
};

const RANK: Record<TickerSeverity, number> = { critical: 0, warning: 1, info: 2 };

const EMPTY_PLAN: Plan = { walls: [], openings: [], rooms: [], items: [] };
const DOOR_COVER = ['garage', 'door', 'gate'];

/**
 * The plan the alert rules read. They only look at entities a plan links, but a phone dashboard has no business hiding a leak because nobody drew the sensor
 * on the plan: every contact, safety and problem sensor and every door-like cover is linked to a throwaway item (the plan's own links win and keep their room).
 */
export function alertPlan(plan: Plan | null, states: Readonly<Record<string, HAState>>): Plan {
  const base = plan ?? EMPTY_PLAN;
  const extra = Object.values(states)
    .filter(
      (s) =>
        domainOf(s.entity_id) === 'binary_sensor' ||
        (domainOf(s.entity_id) === 'cover' && DOOR_COVER.includes(s.attributes.device_class ?? '')),
    )
    .map((s, i) => ({
      id: `ticker${i}`,
      kind: 'sensor',
      x: 0,
      y: 0,
      rot: 0,
      w: 0,
      d: 0,
      h: 0,
      entity: s.entity_id,
    }));
  return { ...base, items: [...base.items, ...extra] };
}

/** The alerts of the home right now (doors left open 15 minutes or more, leaks, smoke...). */
export const homeAlerts = (
  plan: Plan | null,
  states: Readonly<Record<string, HAState>>,
  now: number,
): Alert[] => deriveAlerts(alertPlan(plan, states), { ...states }, now, { openMinutes: 15 });

/** A notification's text as one plain line: Home Assistant sends markdown. */
export const plainText = (md: string): string =>
  md
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

export type TickerInput = {
  alerts: readonly Alert[];
  notes: readonly Notification[];
  anomalies: readonly Anomaly[];
  /** which of the three to include */
  want: { alerts: boolean; notes: boolean; anomalies: boolean };
  max: number;
};

/** The feed: most serious first, newest first inside a severity, one entry per id, at most `max`. */
export function tickerItems(i: TickerInput): TickerItem[] {
  const out: TickerItem[] = [];
  if (i.want.alerts)
    for (const a of i.alerts)
      out.push({
        id: `alert:${a.id}`,
        source: 'alert',
        severity: a.severity,
        title: a.title,
        text: a.message,
        since: a.since,
        entity: a.entity,
      });
  if (i.want.anomalies)
    for (const a of i.anomalies)
      out.push({
        id: `anomaly:${a.id}`,
        source: 'anomaly',
        severity: a.severity === 'warning' ? 'warning' : 'info',
        title: a.title,
        text: a.message,
        since: a.since,
        entity: a.entity,
      });
  if (i.want.notes)
    for (const n of i.notes) {
      const t = Date.parse(n.created_at);
      out.push({
        id: `note:${n.id}`,
        source: 'note',
        severity: 'info',
        title: n.title,
        text: plainText(n.message),
        since: Number.isNaN(t) ? 0 : t,
      });
    }
  const seen = new Set<string>();
  return out
    .filter((x) => !seen.has(x.id) && !!seen.add(x.id))
    .sort(
      (a, b) =>
        RANK[a.severity] - RANK[b.severity] || b.since - a.since || a.id.localeCompare(b.id),
    )
    .slice(0, Math.max(1, i.max));
}

/** "just now", "5 min ago", "2 h ago", "3 days ago"; nothing for an unknown time. */
export function agoWords(since: number, now: number): string {
  if (!since || !Number.isFinite(since)) return '';
  const min = Math.max(0, Math.floor((now - since) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}
