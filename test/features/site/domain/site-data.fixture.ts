import type { SiteData, Site, SiteBuilding, SiteTree } from '@/features/site/domain/site.model';

/** A small, valid `SiteData` (one house, one mapped tree, no ground height). */
export function makeSiteData(overrides: Partial<SiteData> = {}): SiteData {
  return {
    version: 1,
    center: { lat: 48.1, lon: 11.5 },
    radius: 250,
    fetchedAt: 1_700_000_000_000,
    buildings: [makeSiteBuilding()],
    trees: [makeSiteTree()],
    areas: [],
    roads: [],
    attribution: ['Map data: OpenStreetMap contributors'],
    notes: [],
    ...overrides,
  };
}

export function makeSiteBuilding(overrides: Partial<SiteBuilding> = {}): SiteBuilding {
  return {
    id: 'w1',
    ring: [
      [20, 20],
      [30, 20],
      [30, 30],
      [20, 30],
    ],
    height: 6,
    minHeight: 0,
    roof: 'flat',
    roofHeight: 0,
    kind: 'house',
    real: true,
    ...overrides,
  };
}

export function makeSiteTree(overrides: Partial<SiteTree> = {}): SiteTree {
  return { x: -15, y: 10, height: 8, crown: 5, leaf: 'broad', source: 'osm', ...overrides };
}

/** What the plan stores as its `site`: the surroundings on, at a manual point, only the OpenStreetMap layers (no detailed ground, no Overture). */
export function sitePlanSettings(overrides: Partial<Site> = {}): Partial<Site> {
  return {
    enabled: true,
    source: 'manual',
    lat: 48.1,
    lon: 11.5,
    radius: 250,
    terrainFrom: 'standard',
    buildingData: 'osm',
    layers: {
      buildings: true,
      trees: true,
      roads: true,
      water: true,
      terrain: true,
      satellite: false,
    },
    ...overrides,
  };
}
