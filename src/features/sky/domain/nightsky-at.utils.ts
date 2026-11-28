// The sky above a place for one instant, ready for the dome in the scene and the chart (the reading is shared by both). Pure; the hook that feeds it is application/use-night-sky.ts.
import type { Place } from '@/lib/daylight';
import { bodiesAt, limitingMagnitude, type SkyBody } from '@/features/sky/domain/nightsky.utils';
import { equatorialToScene, type Mat3 } from '@/features/sky/domain/nightsky-frame.utils';

export type NightSkyFrame = {
  date: Date;
  place: Place;
  bearing: number;
  /** The brightest-first prefix of the catalogue that is visible has magnitude below this; below about -1.5 it is day and nothing is drawn. */
  limit: number;
  /** J2000 equatorial -> scene direction (see src/features/sky/domain/nightsky-frame.utils.ts). */
  matrix: Mat3;
  sun: SkyBody | undefined;
  moon: SkyBody | undefined;
  /** 0..1 lit share of the Moon (the sky's own reading: Home Assistant's moon sensor when there is one) */
  moonIllumination: number;
  planets: SkyBody[];
};

/** Below this limiting magnitude not even Venus is seen: daylight, so the sky draws nothing at all. */
export const DAY_LIMIT = -1.5;

/** The sky for a date, a place, a plan bearing and what the weather and the moon do to the dark. `sunAlt` is the sun the scene shows (the real one, or a pinned preset's). */
export function nightSkyAt(
  date: Date,
  place: Place,
  bearing: number,
  cloud: number,
  moonIllumination: number,
  sunAlt?: number,
): NightSkyFrame {
  const bodies = bodiesAt(date, place.lat, place.lon);
  const sun = bodies.find((b) => b.id === 'sun');
  const moon = bodies.find((b) => b.id === 'moon');
  const limit = limitingMagnitude(
    sunAlt ?? sun?.alt ?? -90,
    moon?.alt ?? -90,
    moonIllumination,
    cloud,
  );
  return {
    date,
    place,
    bearing,
    limit,
    matrix: equatorialToScene(date, place.lat, place.lon, bearing),
    sun,
    moon,
    moonIllumination,
    planets: bodies.filter((b) => b.id !== 'sun' && b.id !== 'moon'),
  };
}
