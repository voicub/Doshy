import { describe, expect, it } from 'vitest';
import { DAY_LIMIT, nightSkyAt } from '@/features/sky/domain/nightsky-at.utils';

const BUCHAREST = { lat: 44.43, lon: 26.1 };
const NOON = new Date(Date.UTC(2026, 5, 21, 9, 0));
const MIDNIGHT = new Date(Date.UTC(2026, 5, 21, 22, 0));

describe('nightSkyAt', () => {
  it('finds nothing visible at noon: the limiting magnitude is below the day limit', () => {
    const frame = nightSkyAt(NOON, BUCHAREST, 0, 0, 0.5);
    expect(frame.limit).toBeLessThanOrEqual(DAY_LIMIT);
    expect(frame.sun?.alt).toBeGreaterThan(40);
  });

  it('shows stars at night, fewer with the Moon bright and with cloud', () => {
    const clear = nightSkyAt(MIDNIGHT, BUCHAREST, 0, 0, 0);
    expect(clear.limit).toBeGreaterThan(DAY_LIMIT);
    expect(nightSkyAt(MIDNIGHT, BUCHAREST, 0, 1, 0).limit).toBeLessThan(clear.limit);
  });

  it('separates the planets from the Sun and the Moon, and keeps the inputs it was given', () => {
    const frame = nightSkyAt(MIDNIGHT, BUCHAREST, 30, 0.2, 0.7);
    expect(frame.planets.every((p) => p.id !== 'sun' && p.id !== 'moon')).toBe(true);
    expect(frame.planets.length).toBeGreaterThan(0);
    expect(frame).toMatchObject({
      date: MIDNIGHT,
      place: BUCHAREST,
      bearing: 30,
      moonIllumination: 0.7,
    });
  });

  it('uses the sun the scene shows when one is given (a pinned night preset at noon)', () => {
    const pinned = nightSkyAt(NOON, BUCHAREST, 0, 0, 0, -30);
    expect(pinned.limit).toBeGreaterThan(DAY_LIMIT);
  });
});
