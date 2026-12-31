import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  MAX_OPACITY,
  MOTE_OPACITY,
  PATCH_OPACITY,
  GLOW_SHARE,
  MAX_REACH,
  PRISM_INDEX,
  PRISM_S,
  beamLength,
  floorPatch,
  incidence,
  prismCorners,
  prismPositions,
  shaftLevels,
  shaftTravel,
  travelKey,
  wallReach,
  type V3,
} from '@/features/daylight/domain/sun-shaft.utils';

// A window in a wall along world x: local x = world x, local +z (into the room) = world +z.
const X: V3 = [1, 0, 0];
const Z: V3 = [0, 0, 1];
const norm = (v: V3): V3 => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};
/** A sun outside the window (at -z), 30 degrees up. */
const SUN: V3 = norm([0.2, 0.5, -0.85]);

test('the sun shines in when it is outside the glass, and the light then travels down and into the room', () => {
  const t = shaftTravel(SUN, X, Z);
  assert.ok(t);
  assert.ok(t[2] > 0 && t[1] < 0);
  assert.ok(Math.abs(Math.hypot(...t) - 1) < 1e-9);
});

test('no shaft when the sun is behind the glass, grazing it or on the horizon', () => {
  assert.equal(shaftTravel(norm([0.2, 0.5, 0.85]), X, Z), null, 'behind');
  assert.equal(shaftTravel(norm([1, 0.5, -0.02]), X, Z), null, 'grazing');
  assert.equal(shaftTravel(norm([0, 0.01, -1]), X, Z), null, 'on the horizon');
});

test('a mirrored wall side (z axis flipped) gets the sun from the other side', () => {
  assert.equal(shaftTravel(SUN, X, [0, 0, -1]), null);
  assert.ok(shaftTravel(norm([0.2, 0.5, 0.85]), X, [0, 0, -1]));
});

test('a window turned in the plan: the axes rotate, the answer follows', () => {
  const a = Math.PI / 2; // wall along world z: local x = world z, local +z = world -x
  const t = shaftTravel(norm([0.85, 0.5, 0.2]), [0, 0, 1], [-Math.sin(a), 0, Math.cos(a)]);
  assert.ok(t);
  assert.ok(t[2] > 0);
});

test('the beam fades in as the sun swings round to the opening', () => {
  const grazing = shaftTravel(norm([1, 0.5, -0.1]), X, Z);
  assert.ok(grazing);
  assert.ok(incidence(grazing) < 0.05);
  const square = shaftTravel(SUN, X, Z);
  assert.ok(square);
  assert.equal(incidence(square), 1);
  let last = -1;
  for (let z = 0.08; z <= 0.4; z += 0.02) {
    const i = incidence([0, -0.5, z]);
    assert.ok(i >= last);
    last = i;
  }
});

test('the direction key is steady for a creeping sun and changes for a real move', () => {
  const t = shaftTravel(SUN, X, Z);
  assert.ok(t);
  const nudge: V3 = [t[0] + 0.001, t[1], t[2]];
  assert.equal(travelKey(nudge), travelKey(t));
  assert.notEqual(travelKey([t[0] + 0.1, t[1], t[2]]), travelKey(t));
  assert.equal(travelKey(null), 'none');
});

test('a point on the glass is lit down to the floor, never further than the reach', () => {
  const dir = norm([0, -0.5, 0.85]);
  const free = beamLength(1.5, dir, 100);
  assert.ok(Math.abs(1.5 + dir[1] * free) < 1e-9, 'ends at the floor');
  const cut = beamLength(1.5, dir, 1);
  assert.ok(Math.abs(cut * Math.hypot(dir[0], dir[2]) - 1) < 1e-9, 'ends at the wall');
  assert.equal(beamLength(0, dir, 5), 0);
});

test('the prism leaves the glass rectangle and ends on the floor', () => {
  const dir = norm([0.2, -0.5, 0.84]);
  const { near, far } = prismCorners(1.2, 0.9, 2.1, dir, MAX_REACH);
  assert.deepEqual(
    near.map((p) => p[2]),
    [0, 0, 0, 0],
  );
  assert.deepEqual(near[0], [-0.6, 0.9, 0]);
  assert.deepEqual(near[2], [0.6, 2.1, 0]);
  for (const p of far) assert.ok(Math.abs(p[1]) < 1e-9, 'far end on the floor');
  assert.ok(far[2][2] > far[0][2], 'the top edge lands further in than the sill');
});

test('a wall nearer than the floor cuts the prism short', () => {
  const dir = norm([0, -0.5, 0.86]);
  const { far } = prismCorners(1, 0.9, 2.1, dir, 1.2);
  for (const p of far) assert.ok(p[2] <= 1.2 + 1e-9);
  assert.ok(far[2][1] > 0, 'the top edge ends above the floor, on the wall');
});

test('the prism buffers: 16 vertices, 4 faces of 2 triangles, along-beam 0 at the glass and 1 at the far end', () => {
  const dir = norm([0, -0.5, 0.86]);
  const pos = prismPositions(prismCorners(1, 0.9, 2.1, dir, MAX_REACH));
  assert.equal(pos.length, 48);
  assert.equal(PRISM_S.length, 16);
  assert.equal(PRISM_INDEX.length, 24);
  assert.equal(Math.max(...PRISM_INDEX), 15);
  for (let f = 0; f < 4; f++)
    assert.deepEqual([...PRISM_S.slice(f * 4, f * 4 + 4)], [0, 0, 1, 1], `face ${f}`);
  // vertices 0 and 1 of the bottom face are the glass's bottom corners
  assert.deepEqual(
    [...pos.slice(0, 3)].map((v) => Math.round(v * 1e4) / 1e4),
    [-0.5, 0.9, 0],
  );
  assert.deepEqual(
    [...pos.slice(3, 6)].map((v) => Math.round(v * 1e4) / 1e4),
    [0.5, 0.9, 0],
  );
});

test('the sunlit patch is a parallelogram on the floor: nearer edge for the sill, further for the top, slanted with the sun', () => {
  const dir = norm([0.3, -0.5, 0.81]);
  const quad = floorPatch(1, 0.9, 2.1, dir, MAX_REACH);
  assert.ok(quad);
  const [a, b, c, d] = quad;
  assert.ok(Math.abs(b[0] - a[0] - 1) < 1e-9, 'as wide as the glass');
  assert.ok(Math.abs(c[0] - d[0] - 1) < 1e-9);
  assert.ok(c[1] > a[1], 'the top edge lands further in');
  assert.ok(c[0] > b[0], 'and slides sideways with the sun');
});

test('no patch when the next wall stands before the light reaches the floor; a nearer wall shortens it', () => {
  const dir = norm([0, -0.5, 0.86]);
  assert.equal(floorPatch(1, 0.9, 2.1, dir, 0.5), null);
  const full = floorPatch(1, 0.9, 2.1, dir, MAX_REACH);
  const short = floorPatch(1, 0.9, 2.1, dir, 2.2);
  assert.ok(full && short);
  assert.ok(short[2][1] < full[2][1]);
});

const wall = (ax: number, ay: number, bx: number, by: number) => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

test('the reach is the distance to the first wall along the beam, never more than the maximum', () => {
  const walls = [wall(-5, 4, 5, 4), wall(-5, 9, 5, 9)];
  assert.ok(Math.abs(wallReach(walls, { x: 0, y: 0 }, { x: 0, y: 1 }) - 4) < 1e-9);
  assert.equal(wallReach([wall(-5, 20, 5, 20)], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
  assert.equal(wallReach([], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
  assert.equal(wallReach(walls, { x: 0, y: 0 }, { x: 0, y: 0 }), MAX_REACH);
});

test('the beam does not find its own wall, walls beside or behind it, or parallel ones', () => {
  const own = wall(-5, 0, 5, 0);
  assert.equal(wallReach([own], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
  const beside = wall(2, 1, 2, 5); // the beam runs at x = 0 and misses it
  assert.equal(wallReach([beside], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
  const behind = wall(-5, -3, 5, -3);
  assert.equal(wallReach([behind], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
  const parallel = wall(1, 0, 1, 8);
  assert.equal(wallReach([parallel], { x: 0, y: 0 }, { x: 0, y: 1 }), MAX_REACH);
});

test('a slanted beam hits a wall at the slanted distance', () => {
  const walls = [wall(-9, 3, 9, 3)];
  const r = wallReach(walls, { x: 0, y: 0 }, { x: 1, y: 1 });
  assert.ok(Math.abs(r - 3 * Math.SQRT2) < 1e-9);
});

test('levels: the sun draws the beam unless the real rays do, lamps add their glow, a lowered wall removes the beam but not the patch', () => {
  const base = { sun: 0.8, glow: 0, air: 1, realRays: false, cutaway: false };
  const l = shaftLevels(base);
  assert.ok(Math.abs(l.beam - 0.8 * MAX_OPACITY) < 1e-12);
  assert.ok(Math.abs(l.patch - 0.8 * PATCH_OPACITY) < 1e-12);
  assert.equal(shaftLevels({ ...base, realRays: true }).beam, 0, 'the rays draw the sun');
  assert.ok(shaftLevels({ ...base, realRays: true }).patch > 0);
  assert.ok(
    Math.abs(shaftLevels({ ...base, realRays: true }).motes - 0.8 * MOTE_OPACITY) < 1e-12,
    'the dust motes still show in the sun beam the real rays draw',
  );
  const lamps = shaftLevels({ ...base, sun: 0, glow: 1, realRays: true });
  assert.ok(Math.abs(lamps.beam - GLOW_SHARE * MAX_OPACITY) < 1e-12, 'lamp glow still shows');
  const cut = shaftLevels({ ...base, cutaway: true });
  assert.equal(cut.beam, 0);
  assert.equal(cut.motes, 0);
  assert.ok(cut.patch > 0);
  assert.ok(shaftLevels({ ...base, air: 1.4 }).beam > l.beam, 'thicker air');
});
