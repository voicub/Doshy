import { describe, expect, it } from 'vitest';
import { shapeNotifications } from '@/features/alerts/domain/notification.model';
import {
  attentionItems,
  diffNotifications,
  relativeTime,
} from '@/features/alerts/domain/notifications.utils';
import { rawNotification as raw } from './notification.fixture';

describe('diffNotifications', () => {
  const now = shapeNotifications([
    raw('a', '2026-01-01T00:00:00Z'),
    raw('b', '2026-01-02T00:00:00Z'),
  ]);

  it('finds new and gone notifications', () => {
    expect(diffNotifications(['a', 'z'], now)).toEqual({ fresh: [now[0]], gone: ['z'] });
  });

  it('treats everything as new when the inbox was never opened', () => {
    expect(diffNotifications(null, now).fresh).toHaveLength(2);
  });

  it('finds nothing when all were seen', () => {
    expect(diffNotifications(['a', 'b'], now)).toEqual({ fresh: [], gone: [] });
  });
});

describe('relativeTime', () => {
  const now = Date.parse('2026-06-10T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it('says nothing for an unparseable time', () => {
    expect(relativeTime('garbage', now)).toBe('');
  });

  it('reads a clock skewed future time like now', () => {
    expect(relativeTime(new Date(now + 5000).toISOString(), now)).toBe(
      relativeTime(ago(10_000), now),
    );
    expect(relativeTime(ago(10_000), now)).toBe('just now');
  });

  it('counts minutes, hours and days, then gives the date', () => {
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 min ago');
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('3 h ago');
    expect(relativeTime(ago(86_400_000), now)).toBe('1 day ago');
    expect(relativeTime(ago(2 * 86_400_000), now)).toBe('2 days ago');
    expect(relativeTime(ago(20 * 86_400_000), now)).toBe('2026-05-21');
  });
});

describe('attentionItems', () => {
  const st = (state: string, device_class?: string, friendly_name?: string) => ({
    state,
    attributes: { device_class, friendly_name },
  });

  it('lists only problem and battery sensors that are on, by name', () => {
    const out = attentionItems({
      'binary_sensor.leak': st('on', 'problem', 'Leak'),
      'binary_sensor.bat': st('on', 'battery', 'Bedroom battery'),
      'binary_sensor.fine': st('off', 'problem'),
      'binary_sensor.door': st('on', 'door'),
      'sensor.x': st('on', 'problem'),
    });
    expect(out.map((a) => [a.id, a.why])).toEqual([
      ['binary_sensor.bat', 'battery'],
      ['binary_sensor.leak', 'problem'],
    ]);
  });

  it('falls back to the entity id as the name', () => {
    expect(attentionItems({ 'binary_sensor.x': st('on', 'problem') })[0].name).toBe(
      'binary_sensor.x',
    );
  });
});
