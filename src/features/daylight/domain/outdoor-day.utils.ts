// The outdoor conditions of one day, hour by hour: from a weather forecast, from the summer design day, or flat. Feeds the solar gain and overheating models.
// Pure: no React, no clock (the day is an argument). Rough: cloud cover is a guess from the condition word, not a measurement.
import type { ForecastRow } from '@/features/weather/domain/weather-forecast.model';

/** 24 hourly values for local clock hours 0..23 (index = hour). cloud 0..1. */
export type OutdoorDay = {
  temp: number[];
  cloud: number[];
  source: 'forecast' | 'preset' | 'flat';
};

const HOUR_MS = 3_600_000;
const MIN_ROWS = 6;
const DESIGN_MIN_HOUR = 5;
const DESIGN_MAX_HOUR = 16;
const CLEAR_SKY = 0.1;

const CLOUD: Record<string, number> = {
  sunny: 0.1,
  'clear-night': 0.1,
  partlycloudy: 0.5,
  cloudy: 0.85,
  fog: 0.9,
  rainy: 0.9,
  'lightning-rainy': 0.9,
  pouring: 0.95,
  snowy: 0.9,
  'snowy-rainy': 0.9,
  lightning: 0.9,
  windy: 0.4,
  'windy-variant': 0.4,
  exceptional: 0.5,
  hail: 0.9,
  unknown: 0.5,
};

/** Cloud cover 0..1 for a Home Assistant weather condition word (anything unlisted counts as unknown). */
export function cloudOf(condition: string): number {
  return Object.hasOwn(CLOUD, condition) ? CLOUD[condition] : CLOUD.unknown;
}

/** Fill the holes of a sparse hourly list: linear between known hours, edges copy the nearest known one. */
function fillHours(known: readonly (number | undefined)[]): number[] {
  const idx = known.flatMap((v, h) => (v === undefined ? [] : [h]));
  return known.map((_, h) => {
    const prev = idx.filter((i) => i <= h).at(-1);
    const next = idx.find((i) => i >= h);
    if (prev === undefined) return known[next as number] as number;
    if (next === undefined || next === prev) return known[prev] as number;
    const a = known[prev] as number;
    return a + (((known[next] as number) - a) * (h - prev)) / (next - prev);
  });
}

/** Hourly forecast rows for the calendar day `dayStart` (local midnight, epoch ms): null when fewer than 6 rows with a temperature fall in that day. */
export function outdoorFromForecast(
  rows: readonly ForecastRow[],
  dayStart: number,
): OutdoorDay | null {
  const temp: (number | undefined)[] = Array.from({ length: 24 }, () => undefined);
  const cloud: (number | undefined)[] = Array.from({ length: 24 }, () => undefined);
  let used = 0;
  for (const r of rows) {
    const t = Date.parse(r.time);
    if (r.temperature === null || !(t >= dayStart && t < dayStart + 24 * HOUR_MS)) continue;
    const hour = new Date(t).getHours();
    if (temp[hour] === undefined) used++;
    temp[hour] = r.temperature;
    cloud[hour] = cloudOf(r.condition);
  }
  if (used < MIN_ROWS) return null;
  return { temp: fillHours(temp), cloud: fillHours(cloud), source: 'forecast' };
}

/** The design day of the summer preset: a half-cosine up from 05:00 to 16:00 and another down to 05:00 the next morning; clear sky. */
export function presetOutdoorDay(low: number, high: number): OutdoorDay {
  const swing = high - low;
  const temp = Array.from({ length: 24 }, (_, h) => {
    if (h >= DESIGN_MIN_HOUR && h <= DESIGN_MAX_HOUR) {
      const t = (h - DESIGN_MIN_HOUR) / (DESIGN_MAX_HOUR - DESIGN_MIN_HOUR);
      return low + (swing * (1 - Math.cos(Math.PI * t))) / 2;
    }
    const span = 24 - (DESIGN_MAX_HOUR - DESIGN_MIN_HOUR);
    const t = ((h - DESIGN_MAX_HOUR + 24) % 24) / span;
    return high - (swing * (1 - Math.cos(Math.PI * t))) / 2;
  });
  return { temp, cloud: temp.map(() => CLEAR_SKY), source: 'preset' };
}

/** A flat day (used when nothing else is known). */
export function flatOutdoorDay(temp: number, cloud: number): OutdoorDay {
  return {
    temp: Array.from({ length: 24 }, () => temp),
    cloud: Array.from({ length: 24 }, () => cloud),
    source: 'flat',
  };
}
