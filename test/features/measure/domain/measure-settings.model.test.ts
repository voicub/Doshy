import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MEASURE_SETTINGS,
  readMeasureSettings,
} from '@/features/measure/domain/measure-settings.model';

describe('readMeasureSettings', () => {
  it('gives the defaults for anything that is not a record', () => {
    for (const saved of [null, undefined, 'x', 7, []]) {
      expect(readMeasureSettings(saved)).toEqual(DEFAULT_MEASURE_SETTINGS);
    }
  });

  it('keeps a stored choice and turns on only what is exactly true', () => {
    expect(readMeasureSettings({ wallLengths: true, roomAreas: 'yes', walkway: 0.9 })).toEqual({
      wallLengths: true,
      roomAreas: false,
      walkway: 0.9,
    });
  });

  it('refuses a walkway the chips do not offer', () => {
    expect(readMeasureSettings({ walkway: 40 }).walkway).toBe(DEFAULT_MEASURE_SETTINGS.walkway);
    expect(readMeasureSettings({ walkway: '0.7' }).walkway).toBe(DEFAULT_MEASURE_SETTINGS.walkway);
  });
});
