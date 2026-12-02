import { describe, expect, it } from 'vitest';
import { MAX_FLOOR_FILE_BYTES, MAX_WALLS } from '@/features/floor-import/domain/floor-import.model';
import type { ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { parseGeoJson } from '@/features/floor-import/domain/geojson-parse.utils';
import { footprintGeoJson } from './geo-roomplan.fixture';

function ok(json: unknown): ParsedFloor {
  const r = parseGeoJson(typeof json === 'string' ? json : JSON.stringify(json));
  if (!r.ok) throw new Error(r.message);
  return r.parsed;
}

const square = (x: number, y: number, s: number) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
  [x, y],
];

const box = (ws: ParsedFloor['measured']['walls']) => {
  const xs = ws.flatMap((w) => [w.a.x, w.b.x]);
  const ys = ws.flatMap((w) => [w.a.y, w.b.y]);
  return {
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
};

describe('parseGeoJson', () => {
  it('projects lon/lat degrees to metres with north up and a room from the name', () => {
    const p = ok(footprintGeoJson());
    expect(p.unit).toBe('m');
    expect(p.measured.walls).toHaveLength(4);
    const b = box(p.measured.walls);
    expect(b.w).toBeGreaterThan(11.8);
    expect(b.w).toBeLessThan(12.2);
    expect(b.h).toBeGreaterThan(3.9);
    expect(b.h).toBeLessThan(4.1);
    // centred on the middle of the points
    expect(b.minY).toBeCloseTo(-b.maxY, 3);
    // the northern edge (higher latitude) has the smaller plan y
    const north = p.measured.walls.find((w) => w.a.y === b.minY && w.b.y === b.minY);
    expect(north).toBeDefined();
    expect(p.measured.rooms).toEqual([{ poly: expect.any(Array), name: 'Flat' }]);
    expect(p.measured.rooms[0].poly).toHaveLength(4);
    expect(p.layers).toEqual([{ name: 'building', walls: 4 }]);
    expect(p.notes).toEqual([]);
  });

  it('uses projected metres as they are and flips y', () => {
    const p = ok({ type: 'Polygon', coordinates: [square(1000, 2000, 10)] });
    expect(p.notes).toContain(
      'The coordinates look like metres (a projected map), so they were used as metres.',
    );
    expect(p.measured.walls[0]).toMatchObject({
      a: { x: 1000, y: -2000 },
      b: { x: 1010, y: -2000 },
    });
    expect(p.layers).toEqual([{ name: 'footprint', walls: 4 }]);
    expect(p.measured.rooms).toEqual([]);
  });

  it('turns holes into walls too and drops the repeated closing point', () => {
    const p = ok({ type: 'Polygon', coordinates: [square(0, 0, 100), square(40, 40, 20)] });
    expect(p.measured.walls).toHaveLength(8);
  });

  it('reads MultiPolygon, LineString and MultiLineString edges', () => {
    const p = ok({
      type: 'GeometryCollection',
      geometries: [
        { type: 'MultiPolygon', coordinates: [[square(0, 0, 10)], [square(20, 0, 10)]] },
        {
          type: 'LineString',
          coordinates: [
            [0, 50],
            [10, 50],
            [10, 60],
          ],
        },
        {
          type: 'MultiLineString',
          coordinates: [
            [
              [0, 70],
              [5, 70],
            ],
            [
              [0, 80],
              [5, 80],
            ],
          ],
        },
      ],
    });
    expect(p.measured.walls).toHaveLength(8 + 2 + 2);
  });

  it('takes the layer from level or building and the room from ref', () => {
    const p = ok({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { level: '1', ref: '  A1  ' },
          geometry: { type: 'Polygon', coordinates: [square(0, 0, 10)] },
        },
        {
          type: 'Feature',
          properties: { building: 'yes' },
          geometry: { type: 'Polygon', coordinates: [square(20, 0, 10)] },
        },
        {
          type: 'Feature',
          properties: { name: '' },
          geometry: { type: 'Polygon', coordinates: [square(40, 0, 10)] },
        },
      ],
    });
    expect(p.layers.map((l) => l.name)).toEqual(['1', 'yes', 'footprint']);
    expect(p.measured.rooms.map((r) => r.name)).toEqual(['A1']);
  });

  it('trims room names to 80 characters', () => {
    const p = ok({
      type: 'Feature',
      properties: { name: 'n'.repeat(200) },
      geometry: { type: 'Polygon', coordinates: [square(0, 0, 10)] },
    });
    expect(p.measured.rooms[0].name).toHaveLength(80);
  });

  it('notes ignored points once and ignores non-geometry', () => {
    const p = ok({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: null, geometry: { type: 'Point', coordinates: [1, 2] } },
        {
          type: 'Feature',
          properties: null,
          geometry: { type: 'MultiPoint', coordinates: [[1, 2]] },
        },
        {
          type: 'Feature',
          properties: null,
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [5, 0],
            ],
          },
        },
      ],
    });
    expect(p.notes.filter((n) => n.includes('Points'))).toHaveLength(1);
    expect(p.measured.walls).toHaveLength(1);
  });

  it('warns when the data spans a whole site', () => {
    const p = ok({ type: 'Polygon', coordinates: [square(2.35, 48.85, 0.02)] });
    expect(
      p.notes.some((n) => n.startsWith('This looks like a whole site or street, not one flat')),
    ).toBe(true);
  });

  it('fails plainly when there is nothing to import', () => {
    const msg = 'This GeoJSON has no outlines (polygons or lines) to import.';
    expect(parseGeoJson('{"type":"FeatureCollection","features":[]}')).toEqual({
      ok: false,
      message: msg,
    });
    expect(parseGeoJson('{"type":"Point","coordinates":[1,2]}')).toEqual({
      ok: false,
      message: msg,
    });
    expect(parseGeoJson('{"type":"Polygon","coordinates":[[[0,0],[1,1]]]}')).toEqual({
      ok: false,
      message: msg,
    });
  });

  it('never throws on bad input', () => {
    for (const text of [
      '',
      'null',
      '[]',
      '42',
      '"x"',
      '{"type":',
      '\u0000\u0001\u00ff garbage',
      '{"type":"Polygon","coordinates":"x"}',
      '{"type":"Polygon","coordinates":[[[null,"a"],[1],[]]]}',
    ]) {
      expect(parseGeoJson(text).ok).toBe(false);
    }
    expect(
      parseGeoJson('x'.repeat(MAX_FLOOR_FILE_BYTES + 1).slice(0, MAX_FLOOR_FILE_BYTES + 1)).ok,
    ).toBe(false);
  });

  it('survives __proto__ keys in the file', () => {
    const p = ok(
      '{"type":"Feature","__proto__":{"x":1},"properties":{"__proto__":{"name":"evil"}},"geometry":{"type":"Polygon","coordinates":[[[0,0],[10,0],[10,10],[0,10]]]}}',
    );
    expect(p.measured.rooms).toEqual([]);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('stops at too-deep nesting', () => {
    let g: unknown = { type: 'Polygon', coordinates: [square(0, 0, 10)] };
    for (let i = 0; i < 12; i++) g = { type: 'GeometryCollection', geometries: [g] };
    expect(parseGeoJson(JSON.stringify(g)).ok).toBe(false);
  });

  it('caps walls and coordinates read', () => {
    const ring = Array.from({ length: 250000 }, (_, i) => [i * 0.001, (i % 2) * 0.001]);
    const p = ok({ type: 'LineString', coordinates: ring });
    expect(p.measured.walls).toHaveLength(MAX_WALLS);
    expect(p.notes.some((n) => n.includes('very large'))).toBe(true);
  });
});
