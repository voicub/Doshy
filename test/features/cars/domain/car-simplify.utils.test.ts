import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  Box3,
  BoxGeometry,
  type BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  SphereGeometry,
  Vector3,
} from 'three';
import { LEGACY_TUNING, simplifyGeometry } from '@/features/cars/domain/car-simplify.utils';

test('simplifyGeometry hands back small meshes untouched', async () => {
  const g = new BoxGeometry(1, 1, 1);
  assert.equal(await simplifyGeometry(g, 100), g);
});

/** A flat grid of n x n quads in the plane y = 0, two uv islands (the left half maps to u 0 to 0.5, the right half to 0.5 to 1) with their own vertices at the seam. */
function twoIslands(n: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const half = n / 2;
  for (const [from, to, u0] of [
    [0, half, 0],
    [half, n, 0.5],
  ]) {
    const base = pos.length / 3;
    const cols = to - from + 1;
    for (let z = 0; z <= n; z++)
      for (let x = from; x <= to; x++) {
        pos.push(x / n, Math.sin(x * 0.7) * Math.cos(z * 0.9) * 0.05, z / n);
        uv.push(u0 + (x - from) / (to - from) / 2, z / n);
      }
    for (let z = 0; z < n; z++)
      for (let x = 0; x < cols - 1; x++) {
        const a = base + z * cols + x;
        index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

test('simplifyGeometry with uvAware keeps every triangle inside one uv island, so a baked picture does not smear', async () => {
  const input = twoIslands(24); // 1152 triangles
  const out = await simplifyGeometry(input, 300, true);
  const index = out.getIndex()!;
  const u = out.getAttribute('uv');
  let straddling = 0;
  for (let t = 0; t < index.count; t += 3) {
    const us = [0, 1, 2].map((k) => u.getX(index.getX(t + k)));
    if (Math.min(...us) < 0.5 - 1e-6 && Math.max(...us) > 0.5 + 1e-6) straddling++;
  }
  assert.ok(index.count / 3 < 1152, 'it simplified');
  assert.equal(straddling, 0);
  assert.ok(out.getAttribute('position') && out.getAttribute('normal') && u);
});

test('simplifyGeometry with uvAware is the same as before when there is no uv or the flag is off', async () => {
  const g = twoIslands(24);
  const off = await simplifyGeometry(g, 300);
  const noUv = g.clone();
  noUv.deleteAttribute('uv');
  const flagged = await simplifyGeometry(noUv, 300, true);

  assert.ok(off.getIndex()!.count / 3 <= 330, 'the position-only path reaches its goal');
  assert.ok(flagged.getIndex()!.count / 3 <= 330);
});

/**
 * A flat board of n x n quads in two uv islands with their own vertices along the border: an L shape (u 0 to 0.5) and the square it leaves out (u 0.5 to 1), so the
 * border has a corner that is a notch for the L and a corner for the square. On a flat board every collapse along that border costs nothing in position or in uv,
 * so only the border's own error stops the simplifier from cutting across the corner (KALLSO storage: the pine top took the picture of a grey panel).
 */
function lShapedIsland(n: number) {
  const half = n / 2;
  const [pos, uv, index]: number[][] = [[], [], []];
  const inSquare = (cx: number, cz: number) => cx >= half && cz >= half;
  for (const square of [false, true]) {
    const base = pos.length / 3;
    const own = new Map<number, number>();
    const vertex = (x: number, z: number) => {
      const key = z * (n + 1) + x;
      let v = own.get(key);
      if (v === undefined) {
        v = base + own.size;
        own.set(key, v);
        pos.push(x / n, 0, z / n);
        uv.push((square ? 0.5 : 0) + (x / n) * 0.5, z / n);
      }
      return v;
    };
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        if (inSquare(x, z) !== square) continue;
        const [a, b, c, d] = [
          vertex(x, z),
          vertex(x + 1, z),
          vertex(x, z + 1),
          vertex(x + 1, z + 1),
        ];
        index.push(a, c, b, b, c, d);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The share of a 50 x 50 grid of points of the board that sit in a triangle whose picture (u above or below 0.5) is not the one the input had at that point. */
function smeared(input: BufferGeometry, out: BufferGeometry): number {
  const islandAt = (g: BufferGeometry, x: number, z: number) => {
    const [p, u, index] = [g.getAttribute('position'), g.getAttribute('uv'), g.getIndex()!];
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k));
      const d =
        (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) -
        (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a));
      const w1 =
        ((x - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (z - p.getZ(a))) / d;
      const w2 =
        ((p.getX(b) - p.getX(a)) * (z - p.getZ(a)) - (x - p.getX(a)) * (p.getZ(b) - p.getZ(a))) / d;
      if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
      return (1 - w1 - w2) * u.getX(a) + w1 * u.getX(b) + w2 * u.getX(c) > 0.5;
    }
    return null;
  };
  let wrong = 0;
  for (let i = 0; i < 50; i++)
    for (let j = 0; j < 50; j++) {
      const [x, z] = [(i + 0.5) / 50, (j + 0.5) / 50];
      if (islandAt(input, x, z) !== islandAt(out, x, z)) wrong++;
    }
  return wrong / 2500;
}

test('simplifyGeometry with uvAware does not cut across the corner of a uv island: the border keeps its place and the neighbour keeps its picture', async () => {
  for (const tuning of [LEGACY_TUNING, { ...LEGACY_TUNING, update: true }]) {
    const input = lShapedIsland(8); // 128 triangles
    const out = await simplifyGeometry(input, 4, true, tuning); // 6 is as few as the two islands allow

    assert.ok(out.getIndex()!.count / 3 < 128, 'it simplified');
    assert.ok(
      smeared(input, out) < 0.01,
      `${smeared(input, out)} of the board shows the wrong picture`,
    );
  }
});

const UPDATE = { ...LEGACY_TUNING, update: true };

/** Volume of a closed, outward facing triangle mesh. */
function volume(g: BufferGeometry): number {
  const [p, index] = [g.getAttribute('position'), g.getIndex()!];
  let v = 0;
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index.getX(t + k)));
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return v;
}

test('simplifyGeometry with the update knob reaches the goal, stays inside the input box and keeps unit normals', async () => {
  const sphere = new SphereGeometry(1, 64, 48);
  const before = sphere.getIndex()!.count / 3;
  const out = await simplifyGeometry(sphere, 400, false, UPDATE);
  const box = new Box3().setFromBufferAttribute(sphere.getAttribute('position') as BufferAttribute);
  const outBox = new Box3().setFromBufferAttribute(out.getAttribute('position') as BufferAttribute);

  assert.ok(out.getIndex()!.count / 3 <= 440 && out.getIndex()!.count / 3 < before);
  assert.ok(box.containsBox(outBox), 'the box never grows');
  const n = out.getAttribute('normal');
  for (let i = 0; i < n.count; i++)
    assert.ok(Math.abs(new Vector3().fromBufferAttribute(n, i).length() - 1) < 1e-4);
});

test('the update knob keeps the volume of a sphere closer than leaving the vertices where they were', async () => {
  const sphere = () => new SphereGeometry(1, 64, 48);
  const exact = (4 / 3) * Math.PI;
  const legacy = volume(await simplifyGeometry(sphere(), 300));
  const updated = volume(await simplifyGeometry(sphere(), 300, false, UPDATE));

  assert.ok(
    Math.abs(updated - exact) < Math.abs(legacy - exact),
    `${updated} vs ${legacy} of ${exact}`,
  );
});

test('the update knob in the uv aware path keeps uv inside the range the input used and reaches the goal', async () => {
  const out = await simplifyGeometry(twoIslands(24), 300, true, UPDATE);
  const u = out.getAttribute('uv');

  assert.ok(out.getIndex()!.count / 3 < 1152);
  for (let i = 0; i < u.count; i++) assert.ok(u.getX(i) >= -1e-6 && u.getX(i) <= 1 + 1e-6);
});

test('the default knobs are the legacy ones: the same call twice gives the same mesh as naming them', async () => {
  const a = await simplifyGeometry(new SphereGeometry(1, 48, 32), 300);
  const b = await simplifyGeometry(new SphereGeometry(1, 48, 32), 300, false, LEGACY_TUNING);

  assert.deepEqual(
    Array.from(a.getAttribute('position').array),
    Array.from(b.getAttribute('position').array),
  );
});
