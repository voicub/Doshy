import { expect, test } from 'vitest';
import { levelOffset, wavePath } from '@/features/lovelace/domain/lovelace-gauge-liquid.utils';

test('wavePath is closed and covers the width plus one wavelength', () => {
  const d = wavePath(100, 40, 120, 4, 50);
  expect(d.startsWith('M0 40')).toBe(true);
  expect(d.endsWith('Z')).toBe(true);
  const ends = [...d.matchAll(/Q[\d.-]+ [\d.-]+ ([\d.-]+) 40/g)].map((m) => Number(m[1]));
  expect(ends[ends.length - 1]).toBeGreaterThanOrEqual(150);
  expect(ends[1]).toBe(50);
});

test('wavePath alternates crest and trough and is flat without amplitude', () => {
  const d = wavePath(50, 10, 20, 3, 20);
  expect(d).toContain('Q5 4 10 10');
  expect(d).toContain('Q15 16 20 10');
  expect(wavePath(50, 10, 20, 0, 20)).not.toContain('NaN');
  expect(
    [...wavePath(50, 10, 20, 0, 20).matchAll(/Q[\d.]+ (\d+)/g)].every((m) => m[1] === '10'),
  ).toBe(true);
});

test('wavePath survives tiny or zero sizes', () => {
  expect(wavePath(0, 0, 0, 0, 0)).toContain('Z');
  expect(wavePath(-5, 0, 10, 1, -3)).not.toContain('NaN');
});

test('levelOffset maps a level to how far the liquid sits below the top', () => {
  expect(levelOffset(1, 100)).toBe(0);
  expect(levelOffset(0, 100)).toBe(100);
  expect(levelOffset(0.25, 100)).toBe(75);
  expect(levelOffset(NaN, 100)).toBe(100);
  expect(levelOffset(5, 100)).toBe(0);
});
