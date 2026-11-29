// A Home Assistant persistent notification as the inbox shows it, and the sanitiser for what HA sends.
import { isRecord } from '@/core/utils/guards.utils';

export type Notification = { id: string; title: string; message: string; created_at: string };

const MAX = 50;
const ID = /^[A-Za-z0-9_.-]{1,128}$/;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Valid notifications only, newest first. Anything HA sends that is not shaped like a notification is dropped. */
export function shapeNotifications(raw: unknown): Notification[] {
  if (!Array.isArray(raw)) return [];
  const out: Notification[] = [];
  for (const r of raw) {
    if (!isRecord(r)) continue;
    if (typeof r.notification_id !== 'string' || !ID.test(r.notification_id)) continue;
    out.push({
      id: r.notification_id,
      title: str(r.title).trim() || 'Notification',
      message: str(r.message),
      created_at: str(r.created_at),
    });
  }
  return out.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || 0).slice(0, MAX);
}
