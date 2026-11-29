// The surroundings shadow casters shared by the room sunlight analysis and the advisor.
import { siteToPlan } from '@/features/site/domain/geo.utils';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { neighbourOf, type Neighbour } from './daylight-ray.utils';
import {
  homeRect,
  planBuilding,
  planFootprint,
  selectBuildings,
  type PlanBuilding,
} from '@/features/site/domain/site-mesh.model';
import { siteOf, type SiteData, type XY } from '@/features/site/domain/site.model';
import type { Plan } from '@/features/plans/domain/plan.model';

export function neighboursOf(plan: Plan, data: SiteData | undefined): Neighbour[] {
  const site = siteOf(plan.site);
  if (!data || !site.enabled || !site.layers.buildings) return [];
  const toPlan = (p: XY) => siteToPlan(site, plan.bearing ?? 0, p);
  const all = data.buildings
    .map((b) => planBuilding(b, toPlan))
    .filter((b): b is PlanBuilding => !!b);
  const home = homeRect(planBounds(plan));
  const homeC: XY = [(home.x0 + home.x1) / 2, (home.y0 + home.y1) / 2];
  return selectBuildings(all, {
    footprint: planFootprint(plan),
    homes: [toPlan([0, 0]), homeC],
    at: homeC,
    radius: data.radius > 0 ? data.radius : site.radius,
    max: 1200,
  }).map(neighbourOf);
}
