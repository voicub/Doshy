import { expect, test } from 'vitest';
import {
  clampView,
  fitWorld,
  IDENTITY,
  isImageUrl,
  parsePlan,
  pointInPolygon,
  polygonBounds,
  labelPoint,
  polygonCentroid,
  polygonPath,
  tempColor,
  zoomAt,
} from '@/features/lovelace/domain/lovelace-misc-floorplan.utils';

const GOOD = {
  width: 1000,
  height: 600,
  rooms: [
    { name: 'Living', rect: [0, 0, 500, 600], temperature: 'sensor.living_temp' },
    {
      id: 'hall',
      name: 'Hall',
      points: [
        [500, 0],
        [1000, 0],
        [1000, 300],
      ],
    },
  ],
  devices: [
    { entity: 'light.living', x: 250, y: 300 },
    { entity: 'binary_sensor.front_door', x: 1000, y: 100, name: 'Door' },
  ],
};

test('a good plan is read without messages', () => {
  const { plan, errors } = parsePlan(GOOD);
  expect(errors).toEqual([]);
  expect(plan?.rooms).toHaveLength(2);
  expect(plan?.rooms[0].points).toEqual([
    { x: 0, y: 0 },
    { x: 500, y: 0 },
    { x: 500, y: 600 },
    { x: 0, y: 600 },
  ]);
  expect(plan?.rooms[1].id).toBe('hall');
  expect(plan?.devices[1].name).toBe('Door');
});

test('a missing plan or size gives one plain sentence', () => {
  expect(parsePlan(undefined).errors[0]).toContain('"plan" is required');
  expect(parsePlan({ width: 0, height: 5 }).errors[0]).toContain('plan.width and plan.height');
  expect(parsePlan({ width: 10, height: 'x' }).plan).toBeNull();
  expect(parsePlan({ width: 10, height: 10, rooms: 'no' }).errors).toContain(
    'plan.rooms must be a list.',
  );
});

test('bad rooms say which one and what to fix, good ones are kept', () => {
  const { plan, errors } = parsePlan({
    width: 100,
    height: 100,
    rooms: [
      { name: 'A', rect: [0, 0, 0, 5] },
      { name: 'B' },
      {
        name: 'C',
        points: [
          [0, 0],
          [1, 1],
        ],
      },
      { name: 'D', rect: [0, 0, 10, 10], temperature: 'nope' },
      'x',
    ],
  });
  expect(errors).toHaveLength(5);
  expect(errors[0]).toContain('row 1 (A)');
  expect(errors[1]).toContain('needs rect');
  expect(errors[2]).toContain('at least 3 pairs');
  expect(errors[3]).toContain('temperature must be an entity id');
  expect(plan?.rooms.map((r) => r.name)).toEqual(['D']);
});

test('bad devices are reported; devices outside the plan are flagged but kept', () => {
  const { plan, errors } = parsePlan({
    width: 100,
    height: 100,
    devices: [
      { entity: 'light', x: 1, y: 1 },
      { entity: 'light.a', x: 'a', y: 1 },
      { entity: 'light.b', x: 500, y: 1 },
      { entity: 'light.c', x: 1, y: 1 },
    ],
  });
  expect(errors).toHaveLength(3);
  expect(errors[2]).toContain('outside the plan');
  expect(plan?.devices.map((d) => d.entity)).toEqual(['light.b', 'light.c']);
});

test('background must be a safe image address', () => {
  expect(parsePlan({ width: 1, height: 1, background: 'javascript:alert(1)' }).errors[0]).toContain(
    'plan.background',
  );
  expect(parsePlan({ width: 1, height: 1, background: '/local/plan.png' }).plan?.background).toBe(
    '/local/plan.png',
  );
  expect(isImageUrl('https://x.y/a.png')).toBe(true);
  expect(isImageUrl('//evil.com/a.png')).toBe(false);
  expect(isImageUrl('data:image/png;base64,AAAA')).toBe(true);
  expect(isImageUrl('data:text/html;base64,AAAA')).toBe(false);
  expect(isImageUrl(5)).toBe(false);
});

test('polygon path, bounds and centroid', () => {
  const sq = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 20 },
    { x: 0, y: 20 },
  ];
  expect(polygonPath(sq)).toBe('M0 0L10 0L10 20L0 20Z');
  expect(polygonPath([])).toBe('');
  expect(polygonBounds(sq)).toEqual({ x: 0, y: 0, w: 10, h: 20 });
  expect(polygonBounds([])).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  expect(polygonCentroid(sq)).toEqual({ x: 5, y: 10 });
  expect(
    polygonCentroid([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 0 },
    ]),
  ).toEqual({ x: 4, y: 0 });
  expect(polygonCentroid([])).toEqual({ x: 0, y: 0 });
  expect(labelPoint(sq)).toEqual({ x: 5, y: 10 });
});

test('the label point of an L shape lies in its body', () => {
  const l = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 2 },
    { x: 2, y: 2 },
    { x: 2, y: 10 },
    { x: 0, y: 10 },
  ];
  const c = labelPoint(l);
  expect(c).not.toEqual(polygonCentroid(l));
  expect(pointInPolygon(c, l)).toBe(true);
});

test('point in polygon', () => {
  const tri = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 0, y: 10 },
  ];
  expect(pointInPolygon({ x: 2, y: 2 }, tri)).toBe(true);
  expect(pointInPolygon({ x: 9, y: 9 }, tri)).toBe(false);
  expect(pointInPolygon({ x: 1, y: 1 }, [])).toBe(false);
});

test('the plan is fitted and centred in a box', () => {
  expect(fitWorld(1000, 500, 500, 500)).toEqual({ w: 500, h: 250, scale: 0.5 });
  expect(fitWorld(500, 1000, 500, 500, 50)).toEqual({ w: 200, h: 400, scale: 0.4 });
  expect(fitWorld(100, 100, 0, 0).scale).toBe(0);
});

test('views stay inside the box and zoom keeps the pointer fixed', () => {
  const world = fitWorld(1000, 600, 500, 400);
  expect(clampView({ k: 1, x: 99, y: 99 }, world, 500, 400)).toEqual({ k: 1, x: 0, y: 0 });
  const z = zoomAt(IDENTITY, 2, 250, 200, world, 500, 400);
  expect(z.k).toBe(2);
  const far = clampView({ k: 2, x: 9999, y: -9999 }, world, 500, 400);
  expect(far.x).toBe(0);
  expect(far.y).toBeLessThanOrEqual(0);
  expect(clampView({ k: 50, x: 0, y: 0 }, world, 500, 400).k).toBe(8);
  expect(clampView({ k: 0.1, x: 0, y: 0 }, world, 500, 400).k).toBe(1);
  expect(zoomAt({ k: 8, x: 0, y: 0 }, 2, 0, 0, world, 500, 400).k).toBe(8);
  // a point under the pointer before zoom is under it after
  const a = zoomAt(IDENTITY, 2, 100, 100, world, 500, 400);
  const ox = (500 - world.w) / 2;
  const before = 100 - ox;
  expect(100 - ox - a.x).toBeCloseTo(before * 2, 5);
});

test('temperature tint runs blue to red and tolerates a flat range', () => {
  expect(tempColor(10, 10, 30)).toBe('hsl(220 78% 52%)');
  expect(tempColor(30, 10, 30)).toBe('hsl(0 78% 52%)');
  expect(tempColor(20, 10, 30)).toBe('hsl(110 78% 52%)');
  expect(tempColor(5, 10, 30)).toBe('hsl(220 78% 52%)');
  expect(tempColor(5, 10, 10)).toBe('hsl(110 78% 52%)');
});
