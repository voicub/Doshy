// Browser side of the night sky: where the home is, and what the sky looks like there for the date the 3D view and the chart show. One reading per change, shared by the dome in
// the scene and the Tonight's sky chart.
import { useMemo } from 'react';
import { DEFAULT_PLACE, type Place } from '@/features/daylight/domain/daylight.utils';
import { siteCenter } from '@/features/site/domain/geo.utils';
import { nightSkyAt, type NightSkyFrame } from '@/features/sky/domain/nightsky-at.utils';
import { siteOf } from '@/features/site/domain/site.model';
import { useStore } from '@/features/plans/application/plans.store';
import { useSky } from './use-sky';

/** Where the home is: the plan's Site (manual coordinates or Home Assistant's home), else the same default the real sky uses. Stable while the numbers stand. */
export function useHomePlace(): Place {
  const rawSite = useStore((s) => s.plan.site);
  const homeLat = useStore((s) => s.states['zone.home']?.attributes?.latitude); // the two numbers, not the whole states object: it is replaced on every poll
  const homeLon = useStore((s) => s.states['zone.home']?.attributes?.longitude);
  const found = useMemo(
    () =>
      siteCenter(siteOf(rawSite), {
        'zone.home': { attributes: { latitude: homeLat, longitude: homeLon } },
      }),
    [rawSite, homeLat, homeLon],
  );
  const lat = found?.lat ?? DEFAULT_PLACE.lat;
  const lon = found?.lon ?? DEFAULT_PLACE.lon;
  return useMemo(() => ({ lat, lon }), [lat, lon]);
}

/** The sky the scene shows now (the previewed date included: useSky already follows "Preview a date"). Recomputed when the sky's own clock ticks (every 30 s), not on every frame. */
export function useNightSky(): NightSkyFrame {
  const sky = useSky();
  const place = useHomePlace();
  const bearing = useStore((s) => s.plan.bearing ?? 0);
  const { now, elevation } = sky;
  const cloud = sky.weather.cloud;
  const moonLit = sky.moon.illumination;
  return useMemo(
    () => nightSkyAt(now, place, bearing, cloud, moonLit, elevation),
    [now, place, bearing, cloud, moonLit, elevation],
  );
}
