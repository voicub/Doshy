import assert from 'node:assert/strict';
import { test } from 'vitest';
import { latLonToSite } from '@/features/site/domain/geo.utils';
import {
  ELEVATION_BATCH,
  elevationPoints,
  elevationUrl,
  parseElevations,
  smoothGrid,
  terrainFromElevations,
  terrainGrid,
} from '@/features/site/domain/site-elevation.utils';

const C = { lat: 51.4779, lon: -0.0015 };
const near = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

/** What a fake elevation service would answer: a plane rising 0.1 m per metre to the east and 0.05 m per metre to the south, 200 m above sea level at C. */
const plane = (radius: number) => {
  const { n, step } = terrainGrid(radius);
  const raw = elevationPoints(C, n, step).map((p) => {
    const [x, y] = latLonToSite(C, p.lat, p.lon);
    return 200 + 0.1 * x + 0.05 * y;
  });
  return { n, step, raw };
};

test('the grid spans the radius exactly, is odd and never above 21 x 21 or 60 m apart', () => {
  for (const radius of [100, 150, 250, 300, 400, 599, 600]) {
    const { n, step } = terrainGrid(radius);
    assert.ok(n % 2 === 1 && n <= 21 && n >= 11, `${radius}: n=${n}`);
    assert.ok(step <= 60.01, `${radius}: step=${step}`);
    near(((n - 1) / 2) * step, radius);
  }
});

test('smoothing keeps flat and straight slopes as they are and spreads a spike', () => {
  const n = 9;
  const flat = Array.from({ length: n * n }, () => 5);
  smoothGrid(flat, n).forEach((v) => near(v, 5));
  const slope = Array.from({ length: n * n }, (_, i) => i % n);
  const s = smoothGrid(slope, n);
  for (let y = 0; y < n; y++) for (let x = 2; x < n - 2; x++) near(s[y * n + x], x, 1e-9); // away from the edges
  const spike = Array.from({ length: n * n }, (_, i) => (i === 4 * n + 4 ? 10 : 0));
  const sp = smoothGrid(spike, n);
  assert.ok(sp[4 * n + 4] < 10 && sp[4 * n + 4] > 1 && sp[4 * n + 5] > 0);
  near(
    sp.reduce((a, b) => a + b, 0),
    10,
    1e-9,
  );
});

test('the terrain: heights are relative to the centre, east is higher, the centre is 0', () => {
  const { n, step, raw } = plane(250);
  const { h, base, step: rounded } = terrainFromElevations(raw, n, step);
  assert.equal(h.length, n * n);
  const mid = (n - 1) / 2;
  near(h[mid * n + mid], 0, 0.01);
  near(base, 200, 0.1);
  near(h[mid * n + mid + 2] - h[mid * n + mid], 0.1 * 2 * step, 0.05);
  assert.ok(
    h[(mid + 2) * n + mid] > 0,
    'rows run north to south: further down is further south, higher here',
  );
  assert.ok(h[(mid - 2) * n + mid] < 0);
  near(rounded * mid, 250, 0.05);
});

test('the points run row by row from the north-west and the centre is the middle one', () => {
  const { n, step } = terrainGrid(150);
  const pts = elevationPoints(C, n, step);
  assert.equal(pts.length, n * n);
  assert.ok(pts[0].lat > C.lat && pts[0].lon < C.lon, 'first point: north-west');
  near(pts[(n * n - 1) / 2].lat, C.lat, 1e-9);
  near(pts[(n * n - 1) / 2].lon, C.lon, 1e-9);
});

test('a request carries only coordinates, five decimals, and a batch is at most 100 points', () => {
  const pts = elevationPoints(C, 21, terrainGrid(600).step);
  assert.equal(ELEVATION_BATCH, 100);
  const u = elevationUrl(pts.slice(0, ELEVATION_BATCH));
  assert.match(
    u,
    /^https:\/\/api\.open-meteo\.com\/v1\/elevation\?latitude=[-\d.,]+&longitude=[-\d.,]+$/,
  );
  assert.equal(new URL(u).searchParams.get('latitude')?.split(',').length, 100);
  assert.match(u, /latitude=51\.\d{5},/);
});

test('an answer that is not exactly the asked number of finite numbers is not an answer', () => {
  assert.deepEqual(parseElevations({ elevation: [1, 2.5, -3] }, 3), [1, 2.5, -3]);
  for (const body of [
    { elevation: [1, 2, 3] },
    { error: true },
    null,
    'x',
    { elevation: [1, 'x', 3, 4] },
    { elevation: [1, NaN, 3, 4] },
    { elevation: 'abcd' },
  ])
    assert.equal(parseElevations(body, 4), undefined);
});
