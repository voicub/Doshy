import { expect, test } from 'vitest';
import { transformSeries } from '@/features/lovelace/domain/lovelace-gauge-read.utils';

test('transformSeries applies the same transform to every point and keeps time', () => {
  const out = transformSeries(
    [
      { t: 1, v: 1000 },
      { t: 2, v: 2500 },
    ],
    { convert: 'w_to_kw', scale: 2 },
  );
  expect(out).toEqual([
    { t: 1, v: 2 },
    { t: 2, v: 5 },
  ]);
});

test('transformSeries without options copies the series', () => {
  const src = [{ t: 1, v: 1 }];
  const out = transformSeries(src, {});
  expect(out).toEqual(src);
  expect(out).not.toBe(src);
  expect(transformSeries([], { offset: 3 })).toEqual([]);
});
