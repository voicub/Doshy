import { useMemo } from 'react';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { planToSite, siteToPlan } from '@/features/site/domain/geo.utils';
import { useStore } from '@/features/plans/application/plans.store';
import {
  carveWater,
  groundFn,
  homeRect,
  planFootprint,
} from '@/features/site/domain/site-mesh.model';
import type { Site, SiteData, XY } from '@/features/site/domain/site.model';
import type { SiteWorld } from '@/features/site/domain/site-world.model';
import type { Rect } from '@/features/site/domain/site-geom.utils';

/** The shared geometry of the surroundings for the plan on screen (see SiteWorld). */
export function useSiteWorld(site: Site, data: SiteData): SiteWorld {
  const bearing = useStore((s) => s.plan.bearing ?? 0);
  // a string, so a wall drag that does not move the snapped footprint re-renders nothing
  const homeKey = useStore((s) => {
    const r = homeRect(planBounds(s.plan));
    return `${r.x0},${r.y0},${r.x1},${r.y1}`;
  });
  const home = useMemo<Rect>(() => {
    const [x0, y0, x1, y1] = homeKey.split(',').map(Number);
    return { x0, y0, x1, y1 };
  }, [homeKey]);
  const footKey = useStore((s) => {
    const r = planFootprint(s.plan);
    return r ? `${r.x0},${r.y0},${r.x1},${r.y1}` : '';
  });
  const footprint = useMemo<Rect | null>(() => {
    if (!footKey) return null;
    const [x0, y0, x1, y1] = footKey.split(',').map(Number);
    return { x0, y0, x1, y1 };
  }, [footKey]);
  const { dx, dy } = site;
  const toPlan = useMemo(() => (p: XY) => siteToPlan({ dx, dy }, bearing, p), [dx, dy, bearing]);
  const toSite = useMemo(() => (p: XY) => planToSite({ dx, dy }, bearing, p), [dx, dy, bearing]);
  const terrain = site.layers.terrain ? data.terrain : undefined;
  const baseGround = useMemo(() => groundFn(terrain, home, toSite), [terrain, home, toSite]);
  const ground = useMemo(
    () => (site.layers.water ? carveWater(baseGround, data.areas, toPlan) : baseGround),
    [site.layers.water, baseGround, data.areas, toPlan],
  );
  return useMemo(
    () => ({
      site,
      data,
      radius: data.radius > 0 ? data.radius : site.radius,
      home,
      footprint,
      homeC: [(home.x0 + home.x1) / 2, (home.y0 + home.y1) / 2],
      center: toPlan([0, 0]),
      toPlan,
      toSite,
      ground,
      baseGround,
    }),
    [site, data, home, footprint, toPlan, toSite, ground, baseGround],
  );
}
