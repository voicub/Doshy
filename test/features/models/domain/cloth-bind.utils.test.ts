import { describe, expect, it } from 'vitest';
import {
  acrossOf,
  bindVertices,
  writeVertices,
  type MeshRest,
} from '@/features/models/domain/cloth-bind.utils';
import {
  createCloth,
  displacements,
  settle,
  setOpen,
} from '@/features/models/domain/cloth-sim.utils';
import type { ClothSide } from '@/features/models/domain/cloth-pose.utils';

const W = 2;
const H = 2.4;
const grid = (side: ClothSide) => ({ nx: 13, ny: 24, w: W, h: H, side });
const sim = (side: ClothSide) =>
  createCloth({
    nx: 13,
    ny: 24,
    w: W,
    h: H,
    elev: 0,
    wallZ: -0.06,
    side,
    hangY: H,
    hz: 30,
    substeps: 2,
    iterations: 2,
    lightness: 1,
    seed: 1,
  });
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rest = (pos: Float32Array): MeshRest => ({
  pos,
  nrm: null,
  fromSim: IDENTITY,
  normal: IDENTITY,
});

/** A flat sheet of vertices across the whole cloth. */
function sheet(nu: number, nv: number): Float32Array {
  const out = new Float32Array(nu * nv * 3);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = (j * nu + i) * 3;
      out[k] = -W / 2 + (W * i) / (nu - 1);
      out[k + 1] = H - (H * j) / (nv - 1);
    }
  return out;
}

describe('vertex binding', () => {
  it('a vertex on a particle follows exactly that particle', () => {
    const s = sim('left');
    const pos = sheet(13, 24); // the vertices sit on the grid
    const bind = bindVertices(pos, grid('left'));
    setOpen(s, 1);
    settle(s);
    const d = new Float32Array(s.n * 3);
    displacements(s, d);
    const out = new Float32Array(pos.length);
    writeVertices(bind, rest(pos), s, d, 1, out, null);
    for (let p = 0; p < s.n; p++) {
      expect(out[p * 3]).toBeCloseTo(s.pose[p * 3], 4);
      expect(out[p * 3 + 1]).toBeCloseTo(s.pose[p * 3 + 1], 4);
    }
  });

  it('weights are a partition of one: a uniform shift moves every vertex by the same amount', () => {
    const s = sim('left');
    const pos = sheet(40, 70);
    const bind = bindVertices(pos, grid('left'));
    const d = new Float32Array(s.n * 3);
    for (let p = 0; p < s.n; p++) d[p * 3 + 2] = 0.07;
    const out = new Float32Array(pos.length);
    writeVertices(bind, rest(pos), s, d, 0, out, null);
    for (let v = 0; v < out.length / 3; v++) expect(out[v * 3 + 2]).toBeCloseTo(0.07, 5);
  });

  it('stays still when the cloth has not moved and the curtain is drawn', () => {
    const s = sim('left');
    const pos = sheet(30, 50);
    const bind = bindVertices(pos, grid('left'));
    const d = new Float32Array(s.n * 3);
    displacements(s, d);
    const out = new Float32Array(pos.length);
    writeVertices(bind, rest(pos), s, d, 0, out, null);
    expect(Array.from(out)).toEqual(Array.from(pos));
  });

  it('a pair binds each vertex to its own half, so nothing stretches across the gap', () => {
    const s = sim('both');
    const pos = sheet(41, 30);
    setOpen(s, 1);
    settle(s);
    const bind = bindVertices(pos, grid('both'));
    const d = new Float32Array(s.n * 3);
    displacements(s, d);
    const out = new Float32Array(pos.length);
    writeVertices(bind, rest(pos), s, d, 1, out, null);
    const xs = (from: number, to: number) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let v = 0; v < out.length / 3; v++) {
        const u = (pos[v * 3] + W / 2) / W;
        if (u >= from && u <= to) {
          lo = Math.min(lo, out[v * 3]);
          hi = Math.max(hi, out[v * 3]);
        }
      }
      return [lo, hi];
    };
    expect(xs(0, 0.5)[1]).toBeLessThan(-0.2); // the left half stays left
    expect(xs(0.55, 1)[0]).toBeGreaterThan(0.2); // the right half stays right
  });

  it('adds folds that stand out toward the room as the cloth gathers, and updates normals', () => {
    const s = sim('left');
    const pos = sheet(60, 20);
    const bind = bindVertices(pos, grid('left'));
    setOpen(s, 1);
    settle(s);
    const d = new Float32Array(s.n * 3);
    displacements(s, d);
    const out = new Float32Array(pos.length);
    const n0 = new Float32Array(pos.length);
    for (let v = 0; v < n0.length / 3; v++) n0[v * 3 + 2] = 1;
    const nOut = new Float32Array(n0.length);
    writeVertices(bind, { ...rest(pos), nrm: n0 }, s, d, 1, out, nOut);
    let deepest = -Infinity;
    for (let v = 0; v < out.length / 3; v++) deepest = Math.max(deepest, out[v * 3 + 2]);
    expect(deepest).toBeGreaterThan(0.03);
    expect(deepest).toBeLessThan(0.2);
    const tilted = Array.from({ length: nOut.length / 3 }, (_, v) => Math.abs(nOut[v * 3])).some(
      (x) => x > 0.1,
    );
    expect(tilted).toBe(true);
    for (let v = 0; v < nOut.length / 3; v++)
      expect(Math.hypot(nOut[v * 3], nOut[v * 3 + 1], nOut[v * 3 + 2])).toBeCloseTo(1, 4);
  });

  it('measures where vertices sit across the width', () => {
    const across = acrossOf(new Float32Array([-1, 0, 0, 0, 0, 0, 1, 0, 0, 9, 0, 0]), 2);
    expect(Array.from(across)).toEqual([0, 0.5, 1, 1]);
  });
});
