import { expect, test } from 'vitest';
import {
  isActive,
  lastActivated,
  posterColors,
  posterHue,
  posterIcon,
  sinceText,
  sortScenes,
} from '@/features/lovelace/domain/lovelace-home-scenes.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const NOW = Date.parse('2026-05-01T12:00:00Z');
const ago = (ms: number): string => new Date(NOW - ms).toISOString();

test('a poster hue is stable, in range and differs between names', () => {
  expect(posterHue('Movie night')).toBe(posterHue('Movie night'));
  for (const k of ['', 'a', 'Movie night', 'x'.repeat(5000), 'ß☃']) {
    const h = posterHue(k);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(360);
  }
  expect(
    new Set(['Movie', 'Dinner', 'Morning', 'Night', 'Party', 'Relax'].map(posterHue)).size,
  ).toBeGreaterThan(3);
});

test('poster colours wrap the hue', () => {
  expect(posterColors(10).from).toBe('hsl(10 72% 54%)');
  expect(posterColors(350).to).toBe('hsl(32 70% 36%)');
  expect(posterColors(-30).from).toBe('hsl(330 72% 54%)');
});

test('the last run comes from the state of a scene and from last_triggered of a script', () => {
  expect(lastActivated(ent('scene.a', ago(60_000)))).toBe(NOW - 60_000);
  expect(lastActivated(ent('scene.a', 'unknown'))).toBeNull();
  expect(lastActivated(ent('scene.a', 'unavailable'))).toBeNull();
  expect(lastActivated(ent('script.a', 'off', { last_triggered: ago(5000) }))).toBe(NOW - 5000);
  expect(lastActivated(ent('script.a', 'off', { last_triggered: null }))).toBeNull();
  expect(lastActivated(ent('automation.a', 'on', { last_triggered: 'garbage' }))).toBeNull();
  expect(lastActivated(undefined)).toBeNull();
});

test('active: a running script, or something that ran within the window', () => {
  expect(isActive(ent('script.a', 'on'), NOW, 0)).toBe(true);
  expect(isActive(ent('scene.a', ago(5 * 60_000)), NOW, 10)).toBe(true);
  expect(isActive(ent('scene.a', ago(11 * 60_000)), NOW, 10)).toBe(false);
  expect(isActive(ent('scene.a', ago(60_000)), NOW, 0)).toBe(false);
  expect(isActive(ent('scene.a', 'unknown'), NOW, 10)).toBe(false);
  expect(isActive(undefined, NOW, 10)).toBe(false);
  expect(isActive(ent('scene.a', new Date(NOW + 3_600_000).toISOString()), NOW, 10)).toBe(false);
  expect(isActive(ent('script.a', 'off', { last_triggered: ago(60_000) }), NOW, 10)).toBe(true);
});

test('since text', () => {
  expect(sinceText(null, NOW)).toBe('');
  expect(sinceText(NOW - 10_000, NOW)).toBe('just now');
  expect(sinceText(NOW - 5 * 60_000, NOW, 'en')).toBe('5 minutes ago');
  expect(sinceText(NOW - 3 * 3_600_000, NOW, 'en')).toBe('3 hours ago');
  expect(sinceText(NOW - 2 * 86_400_000, NOW, 'en')).toBe('2 days ago');
  expect(sinceText(NOW + 5000, NOW, 'en')).toBe('just now');
  expect(sinceText(NOW - 90_000, NOW, 'not a locale!!')).toBe('1 minute ago');
});

test('posters sort as configured, by name or most recent first', () => {
  const states = statesOf(
    ent('scene.b', ago(60_000), { friendly_name: 'Bravo' }),
    ent('scene.a', ago(3_600_000), { friendly_name: 'Alpha' }),
    ent('scene.c', 'unknown', { friendly_name: 'Charlie' }),
  );
  const rows = ['scene.b', 'scene.c', 'scene.a'].map((entity) => ({ entity }));
  const ids = (m: Parameters<typeof sortScenes>[2]) =>
    sortScenes(rows, states, m).map((r) => r.entity);
  expect(ids('none')).toEqual(['scene.b', 'scene.c', 'scene.a']);
  expect(ids('name')).toEqual(['scene.a', 'scene.b', 'scene.c']);
  expect(ids('recent')).toEqual(['scene.b', 'scene.a', 'scene.c']);
});

test('poster icons by domain with a fallback', () => {
  expect(posterIcon('scene.a')).toBe('mdi:palette');
  expect(posterIcon('script.a')).toBe('mdi:script-text');
  expect(posterIcon('weird.a')).toBe('mdi:play-circle');
});
