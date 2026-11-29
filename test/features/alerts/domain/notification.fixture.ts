import type { Notification } from '@/features/alerts/domain/notification.model';

export const makeNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: 'n1',
  title: 'Update',
  message: 'A new version is out',
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

/** A persistent notification as Home Assistant's WebSocket API sends it. */
export const rawNotification = (
  id: unknown,
  created: string,
  extra: Record<string, unknown> = {},
) => ({
  notification_id: id,
  title: 'T',
  message: 'M',
  created_at: created,
  ...extra,
});
