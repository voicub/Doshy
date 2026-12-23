import { expect, test } from 'vitest';
import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';

test('a space instead of the T parses like the ISO form (Safari rejects the space)', () => {
  expect(parseDateText('2026-05-01 08:00')).toBe(Date.parse('2026-05-01T08:00'));
  expect(parseDateText('2026-05-01 08:00:30')).toBe(Date.parse('2026-05-01T08:00:30'));
  expect(parseDateText(' 2026-05-01 08:00 ')).toBe(Date.parse('2026-05-01T08:00'));
});

test('ISO times, dates and garbage behave like Date.parse', () => {
  expect(parseDateText('2026-05-01T08:00:00+02:00')).toBe(Date.parse('2026-05-01T08:00:00+02:00'));
  expect(parseDateText('2026-05-01')).toBe(Date.parse('2026-05-01'));
  expect(parseDateText('soon')).toBeNaN();
});
