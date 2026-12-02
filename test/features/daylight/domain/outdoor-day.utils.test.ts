import { describe, expect, it } from 'vitest';
import {
  cloudOf,
  flatOutdoorDay,
  outdoorFromForecast,
  presetOutdoorDay,
} from '@/features/daylight/domain/outdoor-day.utils';
import type { ForecastRow } from '@/features/weather/domain/weather-forecast.model';

const dayStart = new Date(2026, 5, 21).getTime();
const row = (hour: number, temperature: number | null, condition = 'sunny'): ForecastRow => ({
  time: new Date(2026, 5, 21, hour).toISOString(),
  condition: condition as ForecastRow['condition'],
  temperature,
  templow: null,
  precipitation: null,
  precipitationProbability: null,
  windSpeed: null,
});

describe('cloudOf', () => {
  it('maps the weather words and falls back to unknown', () => {
    expect(cloudOf('sunny')).toBe(0.1);
    expect(cloudOf('cloudy')).toBe(0.85);
    expect(cloudOf('pouring')).toBe(0.95);
    expect(cloudOf('nonsense')).toBe(0.5);
    expect(cloudOf('constructor')).toBe(0.5);
  });
});

describe('outdoorFromForecast', () => {
  it('returns null when fewer than 6 rows fall in the day', () => {
    const rows = [8, 9, 10, 11, 12].map((h) => row(h, 20));
    expect(outdoorFromForecast(rows, dayStart)).toBeNull();
  });

  it('ignores rows outside the day and rows without a temperature', () => {
    const next = { ...row(10, 20), time: new Date(2026, 5, 22, 10).toISOString() };
    const rows = [8, 9, 10, 11, 12].map((h) => row(h, 20)).concat(next, row(13, null));
    expect(outdoorFromForecast(rows, dayStart)).toBeNull();
  });

  it('puts rows at their local hour, interpolates gaps and copies the edges', () => {
    const rows = [
      row(8, 10, 'cloudy'),
      row(9, 12),
      row(10, 14),
      row(11, 16),
      row(12, 18),
      row(15, 30),
    ];
    const day = outdoorFromForecast(rows, dayStart);
    expect(day?.source).toBe('forecast');
    expect(day?.temp[8]).toBe(10);
    expect(day?.temp[13]).toBeCloseTo(22, 6);
    expect(day?.temp[14]).toBeCloseTo(26, 6);
    expect(day?.temp[0]).toBe(10);
    expect(day?.temp[23]).toBe(30);
    expect(day?.cloud[8]).toBe(0.85);
    expect(day?.cloud[9]).toBe(0.1);
    expect(day?.temp).toHaveLength(24);
  });
});

describe('presetOutdoorDay', () => {
  it('has its minimum at 05:00 and its maximum at 16:00', () => {
    const day = presetOutdoorDay(19, 32);
    expect(day.temp[5]).toBeCloseTo(19, 9);
    expect(day.temp[16]).toBeCloseTo(32, 9);
    expect(Math.min(...day.temp)).toBeCloseTo(19, 9);
    expect(Math.max(...day.temp)).toBeCloseTo(32, 9);
    expect(day.temp.indexOf(Math.max(...day.temp))).toBe(16);
    expect(day.temp.indexOf(Math.min(...day.temp))).toBe(5);
    expect(day.cloud.every((c) => c === 0.1)).toBe(true);
    expect(day.source).toBe('preset');
  });

  it('is continuous across midnight', () => {
    const day = presetOutdoorDay(19, 32);
    expect(Math.abs(day.temp[0] - day.temp[23])).toBeLessThan(2);
  });
});

describe('flatOutdoorDay', () => {
  it('repeats one value', () => {
    const day = flatOutdoorDay(21, 0.3);
    expect(day).toMatchObject({ source: 'flat' });
    expect(new Set(day.temp)).toEqual(new Set([21]));
    expect(new Set(day.cloud)).toEqual(new Set([0.3]));
  });
});
