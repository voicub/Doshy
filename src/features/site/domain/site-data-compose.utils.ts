import { ELEVATION_ATTRIBUTION, TERRAIN_NOTE } from '@/features/site/domain/site-elevation.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import { OSM_ATTRIBUTION, parseOverpass } from '@/features/site/domain/site-osm.utils';
import type { SiteData, SiteTerrain } from '@/features/site/domain/site.model';
import type { SiteDataEntry } from '@/features/site/domain/site-data.repository.interface';

const OSM_FAILED_NOTE =
  'Buildings, roads and trees could not be loaded from OpenStreetMap just now, so none are drawn. Try again in a few minutes.';

/** What the two services gave: the Overpass JSON (undefined when no server answered) and the ground (or the sentence why not). */
export type SiteDataParts = { osm: unknown; ground: { terrain?: SiteTerrain; note?: string } };

/** Puts the parts together with notes and credits. Throws a `SiteError` only when neither service answered. */
export function composeSiteData(
  lat: number,
  lon: number,
  radius: number,
  now: number,
  { osm, ground }: SiteDataParts,
): SiteDataEntry {
  if (osm === undefined && !ground.terrain)
    throw new SiteError(502, 'The map services did not answer just now. Try again in a minute.');
  const parsed =
    osm === undefined
      ? { buildings: [], trees: [], areas: [], roads: [], notes: [OSM_FAILED_NOTE] }
      : parseOverpass(osm, { lat, lon }, radius);
  const notes = [...parsed.notes];
  if (ground.terrain) notes.push(TERRAIN_NOTE);
  else if (ground.note) notes.push(ground.note);
  const attribution = [
    ...(osm === undefined ? [] : [OSM_ATTRIBUTION]),
    ...(ground.terrain ? [ELEVATION_ATTRIBUTION] : []),
  ];
  const data: SiteData = {
    version: 1,
    center: { lat, lon },
    radius,
    fetchedAt: now,
    buildings: parsed.buildings,
    trees: parsed.trees,
    areas: parsed.areas,
    roads: parsed.roads,
    ...(ground.terrain ? { terrain: ground.terrain } : {}),
    attribution,
    notes,
  };
  return { data, complete: osm !== undefined && !!ground.terrain };
}
