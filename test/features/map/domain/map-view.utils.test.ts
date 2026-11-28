import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  distanceM,
  fitPlaces,
  MAX_LAT,
  metresPerPixel,
  pan,
  pinch,
  project,
  radiusPx,
  scaleBar,
  unproject,
  visibleTiles,
  zoomAbout,
  type MapPos,
  type Size,
} from '@/features/map/domain/map-view.utils';

const size: Size = { w: 800, h: 600 };
const home: MapPos = { lat: 48.8584, lon: 2.2945, zoom: 15 };
const near = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('the centre of the map is the middle of the screen and unproject undoes project', () => {
  const mid = project(home, size, home);
  near(mid.x, 400, 1e-6);
  near(mid.y, 300, 1e-6);
  const g = unproject(home, size, project(home, size, { lat: 48.86, lon: 2.3 }));
  near(g.lat, 48.86);
  near(g.lon, 2.3);
});

test('a metre is the same ground everywhere: a 100 m circle is wider on screen far from the equator than metres per pixel there suggest', () => {
  near(metresPerPixel(0, 0), 40075016.686 / 256, 1);
  assert.ok(metresPerPixel(60, 10) < metresPerPixel(0, 10) * 0.51);
  // the circle drawn for a radius measures that radius on the ground: the point radiusPx east of the centre is radius metres away
  const r = radiusPx(500, home.lat, home.zoom);
  const c = project(home, size, home);
  const edge = unproject(home, size, { x: c.x + r, y: c.y });
  near(distanceM(home, edge), 500, 2);
});

test('a place across the date line is drawn next to us, not a world away', () => {
  const p = project({ lat: 0, lon: 179.9, zoom: 8 }, size, { lat: 0, lon: -179.9 });
  assert.ok(p.x > 400 && p.x < 400 + 256);
});

test('visible tiles cover the screen, wrap east-west and stay inside the world north-south', () => {
  const pos: MapPos = { lat: 80, lon: 179.9, zoom: 3 };
  const tiles = visibleTiles(pos, size, 19);
  assert.ok(tiles.every((t) => t.z === 3 && t.x >= 0 && t.x < 8 && t.y >= 0 && t.y < 8));
  assert.ok(
    tiles.some((t) => t.x === 7) && tiles.some((t) => t.x === 0),
    'both sides of the date line',
  );
  const covered = (x: number, y: number) =>
    tiles.some((t) => x >= t.left && x < t.left + t.size && y >= t.top && y < t.top + t.size);
  for (const [x, y] of [
    [0, 300],
    [799, 300],
    [400, 300],
    [400, 299],
  ])
    assert.ok(covered(x, y), `${x},${y}`);
});

test("fractional zoom uses the nearest whole zoom's tiles scaled to fit", () => {
  const tiles = visibleTiles({ ...home, zoom: 15.4 }, size, 19);
  assert.equal(tiles[0].z, 15);
  near(tiles[0].size, 256 * 2 ** 0.4, 1e-6);
  assert.equal(
    visibleTiles({ ...home, zoom: 18.9 }, size, 17)[0].z,
    17,
    'never asks for a deeper tile than the layer has',
  );
});

test('zooming about a point keeps the ground under that point still', () => {
  const at = { x: 650, y: 120 };
  const before = unproject(home, size, at);
  const next = zoomAbout(home, size, at, 17, 19);
  assert.equal(next.zoom, 17);
  const after = unproject(next, size, at);
  near(after.lat, before.lat, 1e-9);
  near(after.lon, before.lon, 1e-9);
});

test("zoom stops at the layer's deepest tile and at the whole world", () => {
  assert.equal(zoomAbout(home, size, { x: 400, y: 300 }, 30, 19).zoom, 19);
  assert.ok(zoomAbout(home, size, { x: 400, y: 300 }, -3, 19).zoom >= Math.log2(600 / 256) - 1e-9);
});

test('dragging moves the ground with the finger', () => {
  const spot = unproject(home, size, { x: 400, y: 300 });
  const next = pan(home, size, 100, -40, 19);
  const now = project(next, size, spot);
  near(now.x, 500, 1e-6);
  near(now.y, 260, 1e-6);
});

test('the map cannot be dragged off the top of the world', () => {
  const next = pan({ lat: 60, lon: 0, zoom: 2 }, size, 0, 5000, 19);
  assert.ok(
    project(next, size, { lat: MAX_LAT, lon: 0 }).y <= 1e-6,
    'the north edge never leaves a gap',
  );
});

test('pinching spreads zoom and the midpoint follows the fingers', () => {
  const prev = [
    { x: 300, y: 300 },
    { x: 500, y: 300 },
  ] as const;
  const next = [
    { x: 200, y: 320 },
    { x: 600, y: 320 },
  ] as const;
  const spot = unproject(home, size, { x: 400, y: 300 });
  const p = pinch(home, size, prev, next, 19);
  near(p.zoom, 16, 1e-9);
  const now = project(p, size, spot);
  near(now.x, 400, 1e-6);
  near(now.y, 320, 1e-6);
});

test('fitting places shows every zone circle in full, padded', () => {
  const places = [
    { lat: 48.8584, lon: 2.2945, radius: 100 },
    { lat: 48.87, lon: 2.31, radius: 5000 },
    { lat: 48.9, lon: 2.2 },
  ];
  const pos = fitPlaces(places, size, 40, 19);
  assert.ok(pos);
  for (const p of places) {
    const c = project(pos, size, p);
    const r = radiusPx(p.radius ?? 0, p.lat, pos.zoom);
    assert.ok(
      c.x - r >= 40 - 1 &&
        c.x + r <= size.w - 40 + 1 &&
        c.y - r >= 40 - 1 &&
        c.y + r <= size.h - 40 + 1,
    );
  }
  assert.equal(fitPlaces([], size, 40, 19), undefined);
  assert.ok(
    fitPlaces([{ lat: 10, lon: 10 }], size, 40, 19)!.zoom <= 17,
    'one dot does not zoom in to the bricks',
  );
});

test('tiles just outside the screen are listed when asked for, so a drag finds them loaded', () => {
  const plain = visibleTiles(home, size, 19);
  const padded = visibleTiles(home, size, 19, 256);
  assert.ok(padded.length > plain.length);
  assert.ok(plain.every((t) => padded.some((p) => p.key === t.key)));
});

test('the scale bar is a round distance that fits', () => {
  for (const mpp of [0.3, 1.7, 9.55, 611]) {
    const b = scaleBar(mpp, 120);
    assert.ok(b.px <= 120 && b.px >= 120 / 2.5 - 1e-9, `${mpp}: ${b.px}`);
    const lead = b.metres / 10 ** Math.floor(Math.log10(b.metres));
    assert.ok(
      [1, 2, 5].some((k) => Math.abs(lead - k) < 1e-9),
      `${mpp}: ${b.metres}`,
    );
  }
});
