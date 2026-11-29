import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Opening, Plan, Room, Wall } from '@/features/plans/domain/plan.model';
import {
  clampView,
  defaultLevel,
  dotsOf,
  fitView,
  floorBounds,
  floorLevels,
  floorOf,
  hitRoom,
  isZoomed,
  itemsPath,
  lerpView,
  lightColor,
  pinch,
  roomGlow,
  segsPath,
  VIEW_H,
  VIEW_W,
  wallLines,
  zoomAt,
  ZOOM_MAX,
} from '@/features/mobile/domain/mobile-floorplan.utils';

const room = (id: string, x: number, y: number, w: number, h: number, level?: string): Room => ({
  id,
  name: id,
  x,
  y,
  w,
  h,
  color: '#fff',
  floor: 'wood',
  level,
});
const wall = (
  id: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  extra: Partial<Wall> = {},
): Wall => ({
  id,
  a: { x: x0, y: y0 },
  b: { x: x1, y: y1 },
  style: 'plaster',
  ...extra,
});
const door = (
  id: string,
  wallId: string,
  t: number,
  width = 1,
  type: Opening['type'] = 'door',
): Opening => ({
  id,
  wallId,
  t,
  width,
  type,
  sill: 0,
  height: 0,
});
const item = (id: string, x: number, y: number, extra: Partial<Item> = {}): Item => ({
  id,
  kind: 'lamp',
  x,
  y,
  rot: 0,
  w: 0,
  d: 0,
  h: 0,
  ...extra,
});
const plan = (extra: Partial<Plan> = {}): Plan => ({
  walls: [],
  openings: [],
  rooms: [],
  items: [],
  ...extra,
});
const light = (id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id: id,
  state,
  attributes,
});
const near = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

// ---- which part of the plan -----------------------------------------------------------------------------------------------

test('a floor holds only its level, with low garden walls told apart', () => {
  const p = plan({
    levels: [
      { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ],
    walls: [
      wall('a', 0, 0, 4, 0),
      wall('b', 0, 0, 0, 4, { level: 'L1' }),
      wall('hedge', 9, 0, 9, 5, { height: 0.8 }),
    ],
    rooms: [
      room('r0', 0, 0, 4, 4),
      room('r1', 0, 0, 4, 4, 'L1'),
      room('ghost', 0, 0, 1, 1, 'gone'),
    ],
  });
  const ground = floorOf(p, 'L0');
  assert.deepEqual(
    ground.walls.map((w) => w.id),
    ['a'],
  );
  assert.deepEqual(
    ground.fences.map((w) => w.id),
    ['hedge'],
  );
  assert.deepEqual(
    ground.rooms.map((r) => r.id),
    ['r0', 'ghost'],
    'an unknown level counts as the first',
  );
  assert.deepEqual(
    floorOf(p, 'L1').rooms.map((r) => r.id),
    ['r1'],
  );
});

test('the levels offered are those with rooms, and the lowest of them is shown first', () => {
  const levels = [
    { id: 'L0', name: 'Garage', elevation: 0, height: 2.78 },
    { id: 'L1', name: 'Home', elevation: 2.78, height: 2.78 },
    { id: 'L2', name: 'Loft', elevation: 5.56, height: 2.78 },
  ];
  const p = plan({ levels, rooms: [room('a', 0, 0, 1, 1, 'L2'), room('b', 0, 0, 1, 1, 'L1')] });
  assert.deepEqual(
    floorLevels(p).map((l) => l.id),
    ['L1', 'L2'],
  );
  assert.equal(defaultLevel(p), 'L1');
  assert.equal(defaultLevel(plan()), 'L0', 'a plan without rooms still has a level');
});

test('the bounds take rooms and house walls, never garden fences, and are at least a metre', () => {
  assert.equal(floorBounds(floorOf(plan(), 'L0')), null);
  const p = plan({
    rooms: [room('a', 1, 2, 4, 3)],
    walls: [wall('w', 0, 0, 6, 0), wall('fence', 50, 50, 60, 50, { height: 1 })],
  });
  assert.deepEqual(floorBounds(floorOf(p, 'L0')), { x: 0, y: 0, w: 6, h: 5 });
  const tiny = plan({ rooms: [room('a', 2, 2, 0, 0)] });
  assert.deepEqual(floorBounds(floorOf(tiny, 'L0')), { x: 2, y: 2, w: 1, h: 1 });
});

test('a point finds the smallest room round it, an alcove before its host', () => {
  const rooms = [room('host', 0, 0, 5, 5), room('alcove', 4, 1, 1, 1), room('other', 8, 0, 2, 2)];
  assert.equal(hitRoom(rooms, 2, 2)?.id, 'host');
  assert.equal(hitRoom(rooms, 4.5, 1.5)?.id, 'alcove');
  assert.equal(hitRoom(rooms, 6, 6), undefined);
  assert.equal(hitRoom(rooms, 5.2, 5.2, 0.3)?.id, 'host', 'a little slack for things on the wall');
});

// ---- pan and zoom ---------------------------------------------------------------------------------------------------------

test('fit shows the whole box centred with padding to spare', () => {
  const v = fitView({ x: 0, y: 0, w: 10, h: 5 }, 20);
  near(v.k, (VIEW_W - 40) / 10);
  near(v.x, 20);
  near(v.y, VIEW_H / 2 - 2.5 * v.k);
  const tall = fitView({ x: 2, y: 2, w: 2, h: 10 }, 20);
  near(tall.k, (VIEW_H - 40) / 10);
  near(tall.x + 3 * tall.k, VIEW_W / 2);
});

test('zooming about a point keeps that point still and stays within limits', () => {
  const v = { x: 10, y: 20, k: 4 };
  const z = zoomAt(v, 2, 100, 80);
  near(z.k, 8);
  near((100 - z.x) / z.k, (100 - v.x) / v.k);
  near((80 - z.y) / z.k, (80 - v.y) / v.k);
  assert.equal(zoomAt(v, 100, 0, 0, 1, 10).k, 10);
  assert.equal(zoomAt(v, 0.001, 0, 0, 3, 10).k, 3);
  assert.deepEqual(zoomAt(v, NaN, 0, 0), v);
  assert.deepEqual(zoomAt(v, -1, 0, 0), v);
});

test('a pinch zooms by the spread of the fingers and follows their middle', () => {
  const v = { x: 0, y: 0, k: 2 };
  const out = pinch(
    v,
    [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ],
    [
      { x: 50, y: 100 },
      { x: 250, y: 100 },
    ],
  );
  near(out.k, 4);
  near((150 - out.x) / out.k, 150 / 2, 1e-6);
  const slid = pinch(
    v,
    [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ],
    [
      { x: 130, y: 120 },
      { x: 230, y: 120 },
    ],
  );
  assert.deepEqual([slid.k, slid.x, slid.y], [2, 30, 20]);
  assert.equal(
    pinch(
      v,
      [
        { x: 5, y: 5 },
        { x: 5, y: 5 },
      ],
      [
        { x: 0, y: 0 },
        { x: 90, y: 0 },
      ],
    ).k,
    2,
    'fingers on one spot do not blow up',
  );
  assert.equal(
    pinch(
      v,
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      [
        { x: 0, y: 0 },
        { x: 1000, y: 0 },
      ],
      1,
      5,
    ).k,
    5,
  );
});

test('the view cannot lose the plan: fit is the smallest zoom, a smaller plan is centred, a bigger one stays covering', () => {
  const box = { x: 0, y: 0, w: 10, h: 5 };
  const fit = fitView(box);
  assert.deepEqual(
    clampView({ k: 0.1, x: 999, y: -999 }, box, fit.k),
    fit,
    'zooming out stops at fit',
  );
  const max = clampView({ k: 1000, x: 0, y: 0 }, box, fit.k);
  near(max.k, fit.k * ZOOM_MAX);
  const dragged = clampView({ k: fit.k * 4, x: 5000, y: -5000 }, box, fit.k);
  assert.ok(
    dragged.x <= 16 && dragged.y <= 300 - 16 - 5 * dragged.k + 1e-6,
    'its left edge cannot leave the padding',
  );
  near(dragged.x, 16);
  near(dragged.y, VIEW_H - 16 - 5 * dragged.k);
  assert.equal(isZoomed(fit, fit.k), false);
  assert.equal(isZoomed(dragged, fit.k), true);
});

test('a glide between two views passes through the middle', () => {
  assert.deepEqual(lerpView({ x: 0, y: 0, k: 1 }, { x: 10, y: 20, k: 3 }, 0.5), {
    x: 5,
    y: 10,
    k: 2,
  });
});

// ---- colours --------------------------------------------------------------------------------------------------------------

test('a light shines its own colour, or warm white when it has none or a broken one', () => {
  assert.equal(lightColor(light('light.a', 'on', { rgb_color: [10, 20, 30] })), '10 20 30');
  assert.equal(lightColor(light('light.a', 'on', { rgb_color: [300, -5, 30.4] })), '255 0 30');
  assert.equal(lightColor(light('light.a', 'on')), '255 214 160');
  assert.equal(lightColor(undefined), '255 214 160');
  assert.equal(lightColor(light('light.a', 'on', { rgb_color: [1, NaN, 3] })), '255 214 160');
});

test('a room glows with the mean colour of its lights that are on, and not at all when none is', () => {
  const states = {
    'light.a': light('light.a', 'on', { rgb_color: [200, 100, 0], brightness: 255 }),
    'light.b': light('light.b', 'on', { rgb_color: [100, 100, 100], brightness: 51 }),
    'light.c': light('light.c', 'off', { rgb_color: [0, 0, 255] }),
  };
  assert.deepEqual(roomGlow(['light.a', 'light.b', 'light.c', 'light.missing'], states), {
    rgb: '150 100 50',
    level: 0.6,
  });
  assert.equal(roomGlow(['light.c', 'light.missing'], states), null);
  assert.equal(roomGlow([], states), null);
  assert.equal(roomGlow(['light.b'], states)?.level, 0.35, 'a dim light still shows');
});

// ---- shapes ---------------------------------------------------------------------------------------------------------------

test('walls are cut where a door or window sits, and the gaps are kept to draw them', () => {
  const { pieces, gaps } = wallLines(
    [wall('w', 0, 0, 10, 0)],
    [door('d', 'w', 0.5, 2), door('x', 'other', 0.5)],
  );
  assert.equal(segsPath(pieces), 'M0 0L4 0M6 0L10 0');
  assert.deepEqual(gaps, [{ a: { x: 4, y: 0 }, b: { x: 6, y: 0 }, type: 'door' }]);
});

test('openings at the ends, overlapping or wider than the wall never draw outside it', () => {
  const w = wall('w', 0, 0, 4, 0);
  assert.equal(segsPath(wallLines([w], [door('a', 'w', 0, 2)]).pieces), 'M1 0L4 0');
  assert.equal(
    segsPath(wallLines([w], [door('a', 'w', 0.5, 20)]).pieces),
    '',
    'a gap as wide as the wall leaves nothing',
  );
  const twice = wallLines([w], [door('a', 'w', 0.4, 1, 'window'), door('b', 'w', 0.5, 1)]);
  assert.equal(segsPath(twice.pieces), 'M0 0L1.1 0M2.5 0L4 0', 'overlapping gaps merge');
  assert.deepEqual(
    wallLines([wall('z', 1, 1, 1, 1)], []).pieces,
    [],
    'a wall without length is skipped',
  );
});

test('furniture is outlined at its size and turn, only inside rooms', () => {
  const rooms = [room('r', 0, 0, 10, 10)];
  assert.equal(itemsPath([item('a', 5, 5, { w: 2, d: 1 })], rooms), 'M4 4.5L6 4.5L6 5.5L4 5.5Z');
  assert.equal(
    itemsPath([item('a', 5, 5, { w: 2, d: 1, rot: 90 })], rooms),
    'M5.5 4L5.5 6L4.5 6L4.5 4Z',
  );
  assert.equal(itemsPath([item('out', 50, 50, { w: 2, d: 1 }), item('flat', 5, 5)], rooms), '');
});

test('device dots sit on their furniture, side by side when they would overlap', () => {
  const rooms = [room('r', 0, 0, 10, 10)];
  const dots = dotsOf(
    [
      item('a', 5, 5, { entity: 'light.a' }),
      item('b', 5.1, 5, { entity: 'light.b' }),
      item('plain', 2, 2),
      item('far', 90, 90, { entity: 'light.far' }),
      item('edge', 10.2, 5, { entity: 'light.edge' }),
    ],
    rooms,
  );
  assert.deepEqual(
    dots.map((d) => d.entity),
    ['light.a', 'light.b', 'light.edge'],
  );
  assert.deepEqual([dots[0].x, dots[0].y], [5, 5]);
  assert.ok(
    Math.hypot(dots[1].x - dots[0].x, dots[1].y - dots[0].y) >= 0.45 - 1e-9,
    'the second moved off the first',
  );
});
