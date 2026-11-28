import { describe, expect, it } from 'vitest';
import { migrateSky } from '@/features/sky/domain/sky-settings.model';

const DEFAULTS = {
  timeMode: 'auto',
  weatherMode: 'auto',
  weatherEntity: 'auto',
  seasonMode: 'auto',
  holidayMode: 'auto',
  easterRite: 'orthodox',
  windMode: 'auto',
  windSpeed: 4,
  windFrom: 270,
  lastPins: null,
};

describe('migrateSky', () => {
  it.each([undefined, null, 'x', 7, []])('gives the defaults for %j', (stored) => {
    expect(migrateSky(stored)).toEqual(DEFAULTS);
  });

  it('keeps every valid field of a saved setting', () => {
    const saved = {
      timeMode: 'manual',
      weatherMode: 'storm',
      weatherEntity: 'weather.garden',
      seasonMode: 'winter',
      holidayMode: 'none',
      easterRite: 'western',
      windMode: 'manual',
      windSpeed: 9,
      windFrom: 45,
    };
    expect(migrateSky(saved)).toEqual({ ...saved, lastPins: null });
  });

  it('replaces only the invalid fields, never the valid ones next to them', () => {
    const out = migrateSky({
      timeMode: 'sometimes',
      weatherMode: 'hail',
      weatherEntity: 'sensor.rain',
      seasonMode: 'monsoon',
      holidayMode: 'carnival',
      easterRite: 'coptic',
      windMode: 'gale',
      windSpeed: Number.NaN,
      windFrom: Infinity,
      lastPins: 12,
    });
    expect(out).toEqual(DEFAULTS);
    expect(migrateSky({ timeMode: 'sometimes', windSpeed: 12 })).toMatchObject({
      timeMode: 'auto',
      windSpeed: 12,
    });
  });

  it('keeps a weather entity only when it is a weather.* id', () => {
    expect(migrateSky({ weatherEntity: 'weather.home' }).weatherEntity).toBe('weather.home');
    expect(migrateSky({ weatherEntity: 'home' }).weatherEntity).toBe('auto');
    expect(migrateSky({ weatherEntity: 5 }).weatherEntity).toBe('auto');
  });
});
