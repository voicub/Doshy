import { describe, expect, it } from 'vitest';
import { noticeOfAlert } from '@/features/alerts/presentation/use-alert-notices';
import { makeAlert } from '@test/features/alerts/domain/alert.fixture';

describe('noticeOfAlert', () => {
  it('keeps the severity, names the room and carries the sentence', () => {
    const n = noticeOfAlert(makeAlert({ roomName: 'Kitchen' }), 0);
    expect(n.severity).toBe('critical');
    expect(n.title).toBe('Water leak \u00b7 Kitchen');
    expect(n.text).toBe('Kitchen leak: water detected');
    expect(n.id).toBe('alert:leak:binary_sensor.kitchen_leak');
  });

  it('offers Acknowledge, Snooze and Details inline, each with an icon for the phone', () => {
    const n = noticeOfAlert(makeAlert(), 2);
    expect(n.actions?.map((a) => a.label)).toEqual(['Acknowledge', 'Snooze', 'Details']);
    expect(n.actions?.every((a) => a.icon)).toBe(true);
    expect(n.weight).toBe(2);
  });

  it('is never quiet and never expires: an alert is answered or it clears', () => {
    const n = noticeOfAlert(makeAlert({ severity: 'warning' }), 0);
    expect(n.severity).toBe('warning');
    expect(n.quiet).toBeUndefined();
    expect(n.ttl).toBeUndefined();
    expect(n.onDismiss).toBeUndefined();
  });
});
