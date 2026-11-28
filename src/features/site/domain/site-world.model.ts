import type { GroundFn } from '@/features/site/domain/site-mesh.model';
import type { Rect } from '@/features/site/domain/site-geom.utils';
import type { Site, SiteData, XY } from '@/features/site/domain/site.model';

/** Everything the surroundings' parts agree on: where the plan sits in the site, how to move points between the two, and the ground height. All in plan axes (x east, z south). */
export type SiteWorld = {
  site: Site;
  data: SiteData;
  /** metres of surroundings drawn */
  radius: number;
  /** the plan's footprint, grown to whole metres: the lawn and the flat ground around it */
  home: Rect;
  /** everything the plan occupies (walls, rooms, garden areas), unsnapped: no neighbour is drawn over it */
  footprint: Rect | null;
  homeC: XY;
  /** the site's centre point in plan axes */
  center: XY;
  toPlan: (p: XY) => XY;
  toSite: (p: XY) => XY;
  /** the ground, with the ponds dug in (when the water layer is on) */
  ground: GroundFn;
  /** the real ground before the ponds were dug in: water surfaces are measured on it */
  baseGround: GroundFn;
};
