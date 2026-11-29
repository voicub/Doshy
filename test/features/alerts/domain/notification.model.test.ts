import { describe, expect, it } from 'vitest';
import { shapeNotifications } from '@/features/alerts/domain/notification.model';
import { rawNotification as raw } from './notification.fixture';

describe('shapeNotifications', () => {
  it('lists the newest first and drops malformed ones', () => {
    const out = shapeNotifications([
      raw('old', '2026-01-01T00:00:00Z'),
      raw('new', '2026-02-01T00:00:00Z'),
      raw('bad id!', '2026-03-01T00:00:00Z'),
      raw(7, 'x'),
      null,
      'x',
      { notification_id: 'n', title: null },
    ]);
    expect(out.map((n) => n.id).filter((id) => id !== 'n')).toEqual(['new', 'old']);
    expect(out).toHaveLength(3);
    expect(out.find((n) => n.id === 'n')?.title).toBe('Notification');
  });

  it('gives nothing for an answer that is not a list', () => {
    expect(shapeNotifications('nope')).toEqual([]);
    expect(shapeNotifications(undefined)).toEqual([]);
  });

  it('keeps at most 50 notifications', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      raw(`n${i}`, `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`),
    );
    const out = shapeNotifications(many);
    expect(out).toHaveLength(50);
    expect(out[0].id).toBe('n59');
  });

  it('trims the title and keeps the message as it is', () => {
    const [n] = shapeNotifications([
      raw('a', '2026-01-01T00:00:00Z', { title: '  Hi  ', message: 'line\nbreak' }),
    ]);
    expect(n).toMatchObject({ title: 'Hi', message: 'line\nbreak' });
  });
});
