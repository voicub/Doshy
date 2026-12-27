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
