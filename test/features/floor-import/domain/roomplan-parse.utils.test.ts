import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { MAX_WALLS } from '@/features/floor-import/domain/floor-import.model';
import type { ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { ROOMPLAN_KINDS, parseRoomPlan } from '@/features/floor-import/domain/roomplan-parse.utils';
import { boxWalls, columns, flatRoom, ROOMS, surface } from './geo-roomplan.fixture';

function ok(json: unknown): ParsedFloor {
  const r = parseRoomPlan(typeof json === 'string' ? json : JSON.stringify(json));
  if (!r.ok) throw new Error(r.message);
  return r.parsed;
}

const NO_WALLS =
  'No walls were found in this scan. Export the room with RoomPlan so it includes walls, then try again.';

describe('parseRoomPlan', () => {
  it('maps every object kind to a real catalog item', () => {
    for (const id of Object.values(ROOMPLAN_KINDS)) expect(CATALOG).toHaveProperty(id);
  });

  it('reads a three room flat: walls, openings, rooms, objects', () => {
    const p = ok(flatRoom());
    expect(p.source).toBe('roomplan');
    expect(p.unit).toBe('m');
    expect(p.layers).toEqual([{ name: 'RoomPlan', walls: 12 }]);
    expect(p.measured.walls).toHaveLength(12);
    // living room, first wall: along x at z = 0, from x 0 to 5 (plan y is world z)
    expect(p.measured.walls[0].a.x).toBeCloseTo(0);
    expect(p.measured.walls[0].b.x).toBeCloseTo(5);
    expect(p.measured.walls[0].a.y).toBeCloseTo(0);
    // a wall turned a quarter along the plan runs along y
    expect(p.measured.walls[2].a.x).toBeCloseTo(0);
    expect(Math.abs(p.measured.walls[2].a.y - p.measured.walls[2].b.y)).toBeCloseTo(4);
    expect(p.measured.rooms.map((r) => r.name)).toEqual(['Living room', 'Bedroom', 'Bathroom']);
    expect(p.measured.rooms[0].poly).toHaveLength(4);
    expect(p.measured.rooms[1].poly[0].x).toBeCloseTo(5);
  });

  it('gives door, doorway and window their size, sill and direction', () => {
    const { openings } = ok(flatRoom()).measured;
    expect(openings.map((o) => o.type)).toEqual(['door', 'door', 'window']);
    expect(openings[0]).toMatchObject({ width: 0.9, height: 2, sill: 0 });
    expect(openings[0].at).toEqual({ x: 5, y: 2 });
    expect(openings[0].angle).toBeCloseTo(0);
    expect(openings[2].sill).toBeCloseTo(0.9);
    expect(openings[2].width).toBe(1.2);
  });

  it('measures the floor level from the lowest wall, wherever the scan started', () => {
    const { openings, objects } = ok(flatRoom(-7.5)).measured;
    expect(openings[2].sill).toBeCloseTo(0.9);
    expect(objects[0].elev).toBeCloseTo(0);
  });

  it('maps objects to catalog kinds with size and turn, and notes what was left out', () => {
    const p = ok(flatRoom());
    expect(p.measured.objects.map((o) => o.kind)).toEqual(['ektorp', 'bed_frame']);
    expect(p.measured.objects[0]).toMatchObject({
      w: 2,
      d: 0.9,
      h: 0.8,
      at: { x: 2.5, y: 3.4 },
      label: 'sofa',
    });
    expect(p.measured.objects[0].rot).toBeCloseTo(90);
    expect(p.notes).toEqual([
      '1 item was left out because there is no matching piece in the catalog (dishwasher).',
    ]);
  });

  it('is tolerant about categories, matrices and dimensions', () => {
    const wall = {
      category: 'wall',
      dimensions: { x: 4, y: 2.5, z: 0 },
      transform: columns(2, 1.25, 1).flat(),
    };
    const door = {
      category: 'door',
      dimensions: [1, 2, 0],
      transform: { columns: columns(2, 1, 1) },
    };
    const p = ok({ walls: [wall], doors: [door] });
    expect(p.measured.walls[0].a).toEqual({ x: 0, y: 1 });
    expect(p.measured.walls[0].b).toEqual({ x: 4, y: 1 });
    expect(p.measured.openings[0].type).toBe('door');
  });

  it('reads a structure of rooms and an array of rooms alike', () => {
    expect(ok({ rooms: [flatRoom(), flatRoom()] }).measured.walls).toHaveLength(24);
    expect(ok([flatRoom()]).measured.walls).toHaveLength(12);
  });

  it('turns a curved wall into straight pieces, in degrees or radians', () => {
    const curved = (angles: object) =>
      surface({ wall: {} }, [6, 2.5, 0], 0, 1.25, 0, 0, {
        curve: { radius: 3, center: [0, 0], ...angles },
      });
    const deg = ok({
      walls: [
        curved({
          startAngle: { value: 0, unit: 'degrees' },
          endAngle: { value: 90, unit: 'degrees' },
        }),
      ],
    });
    const rad = ok({ walls: [curved({ startAngle: 0, endAngle: Math.PI / 2 })] });
    expect(deg.measured.walls).toHaveLength(6);
    expect(rad.measured.walls).toHaveLength(6);
    expect(deg.measured.walls[0].a.x).toBeCloseTo(3);
    expect(deg.measured.walls[5].b.y).toBeCloseTo(3);
    expect(deg.notes).toEqual([]);
  });

  it('draws a curved wall without usable curve data as straight and says so', () => {
    const w = surface({ wall: {} }, [6, 2.5, 0], 0, 1.25, 0, 0, { curve: { radius: 3 } });
    const p = ok({ walls: [w] });
    expect(p.measured.walls).toHaveLength(1);
    expect(p.notes).toEqual(['1 curved wall was drawn as straight.']);
  });

  it('keeps the lowest story and says how many were left out', () => {
    const upstairs = { ...flatRoom(), story: 1 };
    const p = ok({ rooms: [flatRoom(), upstairs] });
    expect(p.measured.walls).toHaveLength(12);
    expect(p.notes).toContain('1 other story was left out; import them one at a time.');
    const p2 = ok({
      rooms: [
        { ...flatRoom(), story: 1 },
        { ...flatRoom(), story: 2 },
        { ...flatRoom(), story: 3 },
      ],
    });
    expect(p2.notes).toContain('2 other stories were left out; import them one at a time.');
  });

  it('gives no rooms when the scan has no floors, and no name for an unidentified section', () => {
    expect(ok({ ...flatRoom(), floors: [] }).measured.rooms).toEqual([]);
    const room = {
      ...flatRoom(),
      sections: [{ label: { unidentified: {} }, center: [2.5, 0, 2] }],
    };
    expect(ok(room).measured.rooms.every((r) => r.name === undefined)).toBe(true);
  });

  it('fails plainly on a scan with no walls and on bad files', () => {
    expect(parseRoomPlan('{"walls":[],"doors":[]}')).toEqual({ ok: false, message: NO_WALLS });
    expect(parseRoomPlan('{}')).toEqual({ ok: false, message: NO_WALLS });
    for (const text of [
      '',
      'null',
      '12',
      '{"walls":',
      '\u0000\u0001\u00ff',
      '{"walls":[null,5,{"transform":"x"}]}',
    ]) {
      expect(parseRoomPlan(text).ok).toBe(false);
    }
    expect(parseRoomPlan(JSON.stringify(flatRoom()).slice(0, 500)).ok).toBe(false);
  });

  it('skips walls with unusable numbers', () => {
    const bad = { category: 'wall', dimensions: [1, 'a', 0], transform: columns(0, 0, 0) };
    const nan = {
      category: 'wall',
      dimensions: [1, 2, 0],
      transform: [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, null, 0, 1],
      ],
    };
    expect(parseRoomPlan(JSON.stringify({ walls: [bad, nan] }))).toEqual({
      ok: false,
      message: NO_WALLS,
    });
  });

  it('caps the number of walls', () => {
    const walls = Array.from({ length: MAX_WALLS + 10 }, (_, i) => boxWalls(ROOMS[0])[0] ?? i);
    expect(ok({ walls }).measured.walls).toHaveLength(MAX_WALLS);
  });
});
