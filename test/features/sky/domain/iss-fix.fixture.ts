import type { IssFix } from '@/features/sky/domain/iss.utils';

/** A believable station fix (over Bucharest at 420 km); `timestamp` is Unix seconds. */
export function makeIssFix(overrides: Partial<IssFix> = {}): IssFix {
  return {
    lat: 44,
    lon: 26,
    altitudeKm: 420,
    velocityKmh: 27600,
    timestamp: Date.UTC(2026, 10, 27, 22) / 1000,
    footprintKm: 4500,
    ...overrides,
  };
}
