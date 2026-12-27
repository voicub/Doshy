import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';

// A baked product model in miniature: one picture atlas, the surface cut into islands that each have their own corners.

/**
 * A bumpy sheet over the plane (x, z) of n x n quads, two uv islands with their own vertices at the seam: the left half
 * maps to u 0 to 0.5 as it is, the right half to u 0.5 to 1 and upside down (so a triangle across the seam shows the picture wrongly).
 */
function twoIslands(n: number): BufferGeometry {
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
        uv.push(u0 + (x - from) / (to - from) / 2, u0 ? 1 - z / n : z / n);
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

export const atlasSheet = (n: number) =>
  new Group().add(new Mesh(twoIslands(n), new MeshStandardMaterial()));

/** A sphere with its uv, `segments` around and `segments * 3 / 4` up: about 1.5 * segments squared triangles. */
export const atlasSphere = (segments: number) =>
  new Group().add(
    new Mesh(new SphereGeometry(1, segments, (segments * 3) / 4), new MeshStandardMaterial()),
  );

/** The uv of the surface of `g` at (x, z), for a mesh that is a height field over that plane; null outside. */
function uvAt(g: BufferGeometry, x: number, z: number): [number, number] | null {
  const p = g.getAttribute('position');
  const u = g.getAttribute('uv');
  const ix = g.getIndex();
  if (!ix) return null;
  for (let t = 0; t < ix.count; t += 3) {
    const [a, b, c] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
    const det =
      (p.getZ(b) - p.getZ(c)) * (p.getX(a) - p.getX(c)) +
      (p.getX(c) - p.getX(b)) * (p.getZ(a) - p.getZ(c));
    if (Math.abs(det) < 1e-12) continue;
    const l0 =
      ((p.getZ(b) - p.getZ(c)) * (x - p.getX(c)) + (p.getX(c) - p.getX(b)) * (z - p.getZ(c))) / det;
    const l1 =
      ((p.getZ(c) - p.getZ(a)) * (x - p.getX(c)) + (p.getX(a) - p.getX(c)) * (z - p.getZ(c))) / det;
    const l2 = 1 - l0 - l1;
    if (l0 < -1e-9 || l1 < -1e-9 || l2 < -1e-9) continue;
    return [
      l0 * u.getX(a) + l1 * u.getX(b) + l2 * u.getX(c),
      l0 * u.getY(a) + l1 * u.getY(b) + l2 * u.getY(c),
    ];
  }
  return null;
}

/** Share of a 40 x 40 grid of points over the sheet where `g` shows a place of the picture more than 0.05 away from where `ref` shows it (or is not there). */
export function uvMismatch(g: BufferGeometry, ref: BufferGeometry): number {
  const steps = 40;
  let bad = 0;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < steps; j++) {
      const [x, z] = [0.01 + (0.98 * (i + 0.5)) / steps, 0.01 + (0.98 * (j + 0.5)) / steps];
      const [a, b] = [uvAt(g, x, z), uvAt(ref, x, z)];
      if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05) bad++;
    }
  return bad / steps ** 2;
}
