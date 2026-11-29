import { describe, expect, it } from 'vitest';
import { neighboursOf } from '@/features/daylight/domain/daylight-neighbours.utils';
import { siteOf, type Site } from '@/features/site/domain/site.model';
import { makePlan, makeRoom, makeWall } from '@test/features/plans/domain/plan.fixture';
import {
  makeSiteBuilding,
  makeSiteData,
  sitePlanSettings,
} from '@test/features/site/domain/site-data.fixture';

const home = (site: Partial<Site>) =>
  makePlan({
    rooms: [makeRoom({ x: 0, y: 0, w: 6, h: 4 })],
    walls: [makeWall({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 } })],
    site: siteOf(site),
  });

describe('the buildings that cast shadows on the home', () => {
  it('are none while the surroundings have not been fetched', () => {
    expect(neighboursOf(home(sitePlanSettings()), undefined)).toEqual([]);
  });

  it('are none while the surroundings are off', () => {
    expect(neighboursOf(home(sitePlanSettings({ enabled: false })), makeSiteData())).toEqual([]);
  });

  it('are none while the buildings layer is off', () => {
    const layers = {
      buildings: false,
      trees: true,
      roads: true,
      water: true,
      terrain: true,
      satellite: false,
    };

    expect(neighboursOf(home(sitePlanSettings({ layers })), makeSiteData())).toEqual([]);
  });

  it('are the mapped buildings around, each with a height to cast a shadow from', () => {
    const data = makeSiteData({ buildings: [makeSiteBuilding({ id: 'a', height: 9 })] });

    const found = neighboursOf(home(sitePlanSettings()), data);

    expect(found).toHaveLength(1);
    expect(JSON.stringify(found[0])).toContain('9');
  });

  it('leave out buildings that are the home itself', () => {
    const ring: [number, number][] = [
      [-2, -2],
      [8, -2],
      [8, 6],
      [-2, 6],
    ];
    const data = makeSiteData({ buildings: [makeSiteBuilding({ id: 'me', ring })] });

    expect(neighboursOf(home(sitePlanSettings()), data)).toEqual([]);
  });
});
