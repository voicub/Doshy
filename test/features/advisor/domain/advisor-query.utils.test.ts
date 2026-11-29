import { describe, expect, it } from 'vitest';
import { advisorQueryPlace } from '@/features/advisor/domain/advisor-query.utils';

describe('advisorQueryPlace', () => {
  it('is undefined without coordinates and reads a finite pair', () => {
    expect(advisorQueryPlace(new URLSearchParams())).toBeUndefined();
    expect(advisorQueryPlace(new URLSearchParams('lat=0&lon=-180'))).toEqual({ lat: 0, lon: -180 });
  });

  it.each(['lat=52', 'lon=13', 'lat=&lon=0', 'lat=NaN&lon=0', 'lat=91&lon=0', 'lat=0&lon=181'])(
    'refuses %s',
    (query) => {
      expect(() => advisorQueryPlace(new URLSearchParams(query))).toThrow(
        expect.objectContaining({
          status: 400,
          code: 'bad_location',
          message: 'Send valid latitude and longitude together.',
        }),
      );
    },
  );
});
