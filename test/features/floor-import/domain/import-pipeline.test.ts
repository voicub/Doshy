import { describe, expect, it } from 'vitest';
import { parseDxf } from '@/features/floor-import/domain/dxf-parse.utils';
import { parseRoomPlan } from '@/features/floor-import/domain/roomplan-parse.utils';
import { parseSvg } from '@/features/floor-import/domain/svg-parse.utils';
import { parseGeoJson } from '@/features/floor-import/domain/geojson-parse.utils';
import type { ParseResult, ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { DEFAULT_IMPORT, buildImport } from '@/features/floor-import/domain/import-plan.utils';
import {
  placeMeasured,
  suggestTidy,
  tidyMeasured,
} from '@/features/floor-import/domain/import-prepare.utils';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { flatDxf, flatSvg } from '@test/features/floor-import/domain/dxf-svg.fixture';
import {
  flatRoom,
  footprintGeoJson,
} from '@test/features/floor-import/domain/geo-roomplan.fixture';

const read = (r: ParseResult): ParsedFloor => {
  if (!r.ok) throw new Error(r.message);
  return r.parsed;
};

/** file text -> parsed -> tidy -> placed -> plan, the way the panel does it with its starting settings. */
function importInto(parsed: ParsedFloor, level = 'L0') {
  const tidy = tidyMeasured(parsed, suggestTidy(parsed));
  const placed = placeMeasured(tidy.measured, {
    squareUp: true,
    turn: 0,
    centre: { x: 0, y: 0 },
    match: null,
  });
  return buildImport(makePlan(), placed, { ...DEFAULT_IMPORT, level });
}

describe('from a file to a plan', () => {
  it('a DXF in millimetres becomes a 7 x 5 m flat with three rooms and its door on a wall', () => {
    const { plan, diff } = importInto(read(parseDxf(flatDxf())));
    const xs = plan.walls.flatMap((w) => [w.a.x, w.b.x]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(7, 1);
    expect(plan.rooms).toHaveLength(3);
    expect(plan.rooms.map((r) => Math.round(r.w * r.h)).sort()).toEqual([9, 12, 14].sort());
    // the fixture's window block stands where there is no wall: it is left out, and the preview says so
    expect(plan.openings.map((o) => o.type)).toEqual(['door']);
    expect(diff.notes.join(' ')).toMatch(/1 door or window sat on no wall/);
    expect(plan.openings.every((o) => plan.walls.some((w) => w.id === o.wallId))).toBe(true);
  });

  it('an SVG that states its size in metres lands in metres', () => {
    const { plan } = importInto(read(parseSvg(flatSvg())));
    const xs = plan.walls.flatMap((w) => [w.a.x, w.b.x]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(7, 1);
    expect(plan.rooms.length).toBeGreaterThanOrEqual(3);
  });

  it('a GeoJSON footprint is a closed room in metres', () => {
    const { plan } = importInto(read(parseGeoJson(JSON.stringify(footprintGeoJson()))));
    expect(plan.walls.length).toBeGreaterThanOrEqual(4);
    expect(plan.rooms.length).toBeGreaterThanOrEqual(1);
  });

  it('a RoomPlan scan gives walls, doors, named rooms and furniture of real catalog kinds', () => {
    const { plan } = importInto(read(parseRoomPlan(JSON.stringify(flatRoom()))));
    expect(plan.walls.length).toBeGreaterThanOrEqual(4);
    expect(plan.openings.length).toBeGreaterThan(0);
    expect(plan.rooms.length).toBeGreaterThan(0);
    expect(plan.items.length).toBeGreaterThan(0);
  });

  it('switching a layer off leaves its walls out', () => {
    const parsed = read(parseDxf(flatDxf()));
    const kept = tidyMeasured(parsed, { ...suggestTidy(parsed), layersOff: ['WALLS'] });
    expect(kept.measured.walls).toEqual([]);
  });

  it('tells a real length from the unit: the longest side can be fixed from one known length', () => {
    const parsed = read(parseDxf(flatDxf()));
    const fixed = tidyMeasured(parsed, { ...suggestTidy(parsed), realLongest: 14 }).measured;
    const xs = fixed.walls.flatMap((w) => [w.a.x, w.b.x]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(14, 1);
  });
});
