// What the inbox says about notifications and the sensors that need a look. Pure.
import type { Notification } from '@/features/alerts/domain/notification.model';

/** Notifications the user has not seen yet, and which ones have gone since (dismissed in HA or here). `seen` null = never opened. */
export function diffNotifications(seen: readonly string[] | null, now: readonly Notification[]) {
  const have = new Set(now.map((n) => n.id));
  const known = new Set(seen ?? []);
  return {
    fresh: now.filter((n) => !known.has(n.id)),
    gone: (seen ?? []).filter((id) => !have.has(id)),
  };
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function relativeTime(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(t).toISOString().slice(0, 10);
}

type States = Record<
  string,
  { state: string; attributes: { friendly_name?: string; device_class?: string } }
>;
export type Attention = { id: string; name: string; why: 'problem' | 'battery' };

/** Sensors that are reporting a problem or a low battery right now. */
export function attentionItems(states: States): Attention[] {
  const out: Attention[] = [];
  for (const [id, st] of Object.entries(states)) {
    if (!id.startsWith('binary_sensor.') || st.state !== 'on') continue;
    const why =
      st.attributes.device_class === 'problem'
        ? 'problem'
        : st.attributes.device_class === 'battery'
          ? 'battery'
          : null;
    if (why) out.push({ id, name: st.attributes.friendly_name ?? id, why });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
