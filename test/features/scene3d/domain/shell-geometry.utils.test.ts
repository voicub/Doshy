import { describe, expect, it } from 'vitest';
import { BufferGeometry, Vector3 } from 'three';
import {
  WALL_EDGE,
  shellBox,
  toGeometry,
  wallBox,
} from '@/features/scene3d/domain/shell-geometry.utils';
import type { MeshData } from '@/features/plans/domain/shell-detail.utils';

const ONE_METRE = () => ({ tile: 1 });

describe('toGeometry', () => {
  it('wraps plain typed arrays as position, normal, uv and index and keeps the groups', () => {
    const data: MeshData = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
      indices: new Uint32Array([0, 1, 2]),
      groups: [{ start: 0, count: 3, tag: 2 }],
    };
    const g = toGeometry(data);
    expect(g).toBeInstanceOf(BufferGeometry);
    expect(g.getAttribute('position').count).toBe(3);
    expect(g.getAttribute('normal').count).toBe(3);
    expect(g.getAttribute('uv').itemSize).toBe(2);
    expect(g.index?.count).toBe(3);
    expect(g.groups).toEqual([{ start: 0, count: 3, materialIndex: 2 }]);
  });
});

describe('shellBox', () => {
  it('is a sharp box of the asked size with six material groups when segments is 0', () => {
    const g = shellBox(2, 1, 3, 0, 0, [0, 0, 0], ONE_METRE);
    g.computeBoundingBox();
    expect(g.boundingBox?.getSize(new Vector3()).toArray()).toEqual([2, 1, 3]);
    expect(g.groups).toHaveLength(6);
  });

  it('writes uvs in metres: a face two metres wide spans two tiles of one metre', () => {
    const g = shellBox(2, 1, 3, 0, 0, [0, 0, 0], ONE_METRE);
    const uv = g.getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeGreaterThan(1.9);
  });

  it('lines neighbours up through the origin offset: moving the origin by a tile moves the uvs by one', () => {
    const at = (x: number) => {
      const g = shellBox(1, 1, 1, 0, 0, [x, 0, 0], ONE_METRE);
      const uv = g.getAttribute('uv');
      return Array.from({ length: uv.count }, (_, i) => uv.getX(i) + uv.getY(i));
    };
    const a = at(0);
    const b = at(1);
    expect(b.some((v, i) => Math.abs(v - a[i] - 1) < 1e-6)).toBe(true);
  });

  it('rounds the edges with more vertices when asked for segments', () => {
    const sharp = shellBox(1, 1, 1, 0, 0, [0, 0, 0], ONE_METRE);
    const round = shellBox(1, 1, 1, 3, 0.1, [0, 0, 0], ONE_METRE);
    expect(round.getAttribute('position').count).toBeGreaterThan(
      sharp.getAttribute('position').count,
    );
  });
});

describe('wallBox', () => {
  it('builds a slab of the wall size centred on its origin with uvs in metres', () => {
    const g = wallBox(4, 2.5, 0.12, 2, WALL_EDGE, [2, 1.25, 0], ONE_METRE);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(4, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(2.5, 6);
    expect(box.max.z - box.min.z).toBeCloseTo(0.12, 6);
    expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count);
  });
});
