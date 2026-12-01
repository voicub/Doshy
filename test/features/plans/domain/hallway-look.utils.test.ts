import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  HALL_LEN_MAX,
  HALL_LEN_MIN,
  HALL_W_MAX,
  HALL_W_MIN,
  doorTarget,
  hallLookOf,
  liftRuns,
  mergeHallLook,
  normalizeHallLook,
  stairDoorPasses,
} from '@/features/plans/domain/hallway-look.utils';
import {
  HALL_LEN,
  HALL_W,
  STAIR_DOOR_H,
  endWallPieces,
  hallwayOf,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import type { HallwayLook, Plan, Room, Wall } from '@/features/plans/domain/plan.model';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const room = (id: string, x: number, y: number, w: number, h: number): Room => ({
  id,
  name: id,
  x,
  y,
  w,
  h,
  floor: 'wood',
  color: '#fff',
});
/** A flat 10 m wide, 3 m deep, with its front door in the middle of the north wall, on a floor a metre above the ground. */
const flat = (hallway?: HallwayLook, extra: Partial<Plan> = {}): Plan => ({
  walls: [
    { id: 'n', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, style: 'plaster' },
    { id: 'e', a: { x: 10, y: 0 }, b: { x: 10, y: 3 }, style: 'plaster' },
    { id: 's', a: { x: 10, y: 3 }, b: { x: 0, y: 3 }, style: 'plaster' },
    { id: 'w', a: { x: 0, y: 3 }, b: { x: 0, y: 0 }, style: 'plaster' },
  ],
  rooms: [room('hall', 0, 0, 10, 3)],
  items: [],
  levels: [{ id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 }],
  building: { type: 'apartment', ...(hallway ? { hallway } : {}) },
  openings: [{ id: 'd', wallId: 'n', t: 0.5, width: 0.9, height: 2.1, sill: 0, type: 'door' }],
  ...extra,
});
const hall = (p: Plan): Hallway => {
  const h = hallwayOf(p);
  assert.ok(h, 'the corridor exists');
  return h;
};

test('no saved look reads as the corridor always was', () => {
  const look = normalizeHallLook(undefined);
  assert.equal(look.length, HALL_LEN);
  assert.equal(look.width, HALL_W);
  assert.equal(look.floor, 'terrazzo');
  assert.deepEqual(
    [look.windows, look.extinguisher, look.mailboxes, look.lift.on],
    [true, true, true, true],
  );
  assert.deepEqual(
    [look.neighbours.count, look.neighbours.first, look.neighbours.mats],
    [3, 4, 'one'],
  );
  assert.equal(look.flat.number, '5');
  assert.deepEqual(
    [look.stairDoor.state, look.lift.state, look.stairDoor.end],
    ['auto', 'auto', 'auto'],
  );
  const h = hall(flat());
  near(h.x1 - h.x0, HALL_LEN);
  near(h.depth, HALL_W);
  assert.equal(h.features.filter((f) => f.kind === 'neighbour').length, 2);
  assert.deepEqual(
    h.features.filter((f) => f.kind === 'neighbour').map((f) => f.number),
    [4, 6],
  );
});

test('every field is bounded and anything damaged falls back to its default', () => {
  const look = normalizeHallLook({
    length: 99,
    width: -4,
    wallColor: 'red',
    lightColor: '#ABCDEF',
    floor: 'lava',
    flat: { number: '<script>', mat: 'yes' },
    neighbours: { count: 40, first: 0, color: '#12', material: 'gold', mats: 7 },
    stairDoor: { end: 'up', color: 5, state: 'ajar', entity: 'not an entity!' },
    lift: { at: 'roof', width: 9, speed: 'warp', entity: 'cover.lift_door' },
  });
  assert.equal(look.length, HALL_LEN_MAX);
  assert.equal(look.width, HALL_W_MIN);
  assert.equal(look.wallColor, normalizeHallLook(undefined).wallColor);
  assert.equal(look.lightColor, '#abcdef', 'colours are lower case');
  assert.equal(look.floor, 'terrazzo');
  assert.equal(look.flat.number, '5');
  assert.equal(look.flat.mat, false);
  assert.deepEqual(look.neighbours, {
    count: 6,
    first: 1,
    color: null,
    material: 'painted',
    mats: 'one',
  });
  assert.deepEqual(
    [look.stairDoor.end, look.stairDoor.state, look.stairDoor.entity],
    ['auto', 'auto', null],
  );
  assert.deepEqual(
    [look.lift.at, look.lift.width, look.lift.speed, look.lift.entity],
    ['near', 1.4, 'normal', 'cover.lift_door'],
  );
  assert.equal(normalizeHallLook({ length: 1, width: 99 }).length, HALL_LEN_MIN);
  assert.equal(normalizeHallLook({ width: 99 }).width, HALL_W_MAX);
  assert.deepEqual(normalizeHallLook('junk'), normalizeHallLook(undefined));
  assert.deepEqual(normalizeHallLook([1, 2]), normalizeHallLook(undefined));
});

test('a door plate keeps up to four plain characters', () => {
  assert.equal(normalizeHallLook({ flat: { number: ' 12B ' } }).flat.number, '12B');
  assert.equal(normalizeHallLook({ flat: { number: '12345' } }).flat.number, '5');
  assert.equal(normalizeHallLook({ flat: { number: '' } }).flat.number, '5');
});

test('doors follow the entity first, then the setting, then a walker coming near', () => {
  assert.equal(doorTarget('auto', undefined, false), 0);
  assert.equal(doorTarget('auto', undefined, true), 1);
  assert.equal(doorTarget('open', undefined, false), 1);
  assert.equal(doorTarget('closed', undefined, true), 0);
  assert.equal(doorTarget('closed', true, false), 1, 'a real open door is drawn open');
  assert.equal(doorTarget('open', false, false), 0, 'a real closed door is drawn closed');
  assert.equal(doorTarget('auto', false, true), 1, 'but a walker coming near still opens it');
  assert.equal(doorTarget('closed', false, true), 0);
});

test('a shut stairwell door is solid and an out of order or switched off lift does not run', () => {
  assert.equal(stairDoorPasses(normalizeHallLook({ stairDoor: { state: 'closed' } })), false);
  assert.equal(stairDoorPasses(normalizeHallLook({ stairDoor: { state: 'open' } })), true);
  assert.equal(liftRuns(normalizeHallLook({ lift: { state: 'closed' } })), false);
  assert.equal(liftRuns(normalizeHallLook({ lift: { on: false } })), false);
  assert.equal(liftRuns(normalizeHallLook(undefined)), true);
});

test('merging a patch keeps the other fields, and undefined puts a field back to its default', () => {
  const a = mergeHallLook(
    { lift: { finish: 'brass', width: 1 } },
    { lift: { speed: 'fast' }, length: 5 },
  );
  assert.deepEqual(a, { lift: { finish: 'brass', width: 1, speed: 'fast' }, length: 5 });
  const b = mergeHallLook(a, {
    lift: { finish: undefined, width: undefined, speed: undefined },
    length: undefined,
  });
  assert.deepEqual(b, {}, 'an emptied group goes away');
});

test('the length and width reshape the corridor, the stairwell end follows the owner, the lift and neighbours make room for each other', () => {
  const h = hall(flat({ length: 5, width: 2.4 }));
  near(h.x1 - h.x0, 5);
  near(h.depth, 2.4);
  assert.equal(hall(flat({ stairDoor: { end: 'left' } })).stairEnd, 1);
  assert.equal(hall(flat({ stairDoor: { end: 'right' } })).stairEnd, -1);
  const off = hall(flat({ lift: { on: false } }));
  assert.equal(
    off.features.some((f) => f.kind === 'lift'),
    false,
  );
  assert.equal(
    off.features.filter((f) => f.kind === 'neighbour').length,
    3,
    'a corridor without a lift holds the neighbour it made room for',
  );
  const mid = hall(flat({ lift: { at: 'middle' }, length: 9 }));
  const lift = mid.features.find((f) => f.kind === 'lift')!;
  for (const n of mid.features.filter((f) => f.kind === 'neighbour'))
    assert.ok(Math.abs(n.x - lift.x) >= 1.3, 'no neighbour door on the lift');
  assert.ok(lift.x > mid.x0 + 2 && lift.x < mid.x1 - 2, 'the middle is the middle');
});

test('the owner picks how many neighbour doors, their numbers and doormats', () => {
  const none = hall(flat({ neighbours: { count: 0 } }));
  assert.equal(
    none.features.some((f) => f.kind === 'neighbour'),
    false,
  );
  const many = hall(flat({ neighbours: { count: 6, first: 10, mats: true }, length: 12 }));
  const doors = many.features.filter((f) => f.kind === 'neighbour');
  assert.ok(doors.length >= 4 && doors.length <= 6);
  assert.deepEqual(
    doors.map((f) => f.number),
    doors.map((_, i) => 10 + 2 * i),
  );
  assert.ok(doors.every((f) => f.mat));
  assert.ok(hall(flat({ neighbours: { mats: false } })).features.every((f) => !f.mat));
  const off = hall(flat({ extinguisher: false, mailboxes: false, windows: false }));
  assert.equal(
    off.features.some((f) => ['extinguisher', 'mailboxes', 'window'].includes(f.kind)),
    false,
  );
});

test('the stairwell exit is free on an open flat, with a stair as long as the flat is raised', () => {
  const h = hall(flat());
  assert.equal(h.exit.clear, true);
  const st = h.exit.stairs!;
  assert.ok(st && st.count >= 6 && st.elevation === 1);
  assert.equal(
    hall(flat(undefined, { levels: [{ id: 'L0', name: 'G', elevation: 0, height: 2.78 }] })).exit
      .stairs,
    null,
  );
});

test('a wall or room outside the stairwell end shuts the way out and the end wall stays whole', () => {
  const wall: Wall = { id: 'x', a: { x: 2, y: -3 }, b: { x: 2, y: 0 }, style: 'plaster' };
  const h = hall(flat(undefined, { walls: [...flat().walls, wall] }));
  assert.equal(h.exit.clear, false);
  assert.equal(endWallPieces(h, h.stairEnd, 2.58).length, 1);
});

test('the stairwell end wall has its doorway cut out, so an open door shows the way out', () => {
  const h = hall(flat());
  const pieces = endWallPieces(h, h.stairEnd, 2.58);
  assert.equal(pieces.length, 3);
  const [a, b, lintel] = pieces;
  near(b.z0 - a.z1, 1.0);
  assert.equal(lintel.y0, STAIR_DOOR_H);
  assert.equal(
    endWallPieces(h, h.stairEnd, 0.9).length,
    2,
    'cut-away walls are lower than the door',
  );
  assert.equal(
    endWallPieces(h, -h.stairEnd as 1 | -1, 2.58).length,
    1,
    'the other end stays whole',
  );
});

test('hallLookOf reads the building and survives a plan with no look', () => {
  assert.equal(hallLookOf(flat()).length, HALL_LEN);
  assert.equal(hallLookOf(flat({ length: 4 })).length, 4);
  assert.equal(hallLookOf({}).length, HALL_LEN);
});
