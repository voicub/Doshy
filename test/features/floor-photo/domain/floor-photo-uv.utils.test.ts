import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { turnUv } from '@/features/floor-photo/domain/floor-photo-uv.utils';

const geometry = (uvs: number[]) => {
  const geo = new BufferGeometry();
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  return geo;
};
const uvsOf = (geo: BufferGeometry) => [...(geo.getAttribute('uv').array as Float32Array)];

describe('turnUv', () => {
  it('turns the uvs a quarter turn about the origin', () => {
    const geo = geometry([1, 0, 0, 2]);
    turnUv(geo, 90);
    const [a, b, c, d] = uvsOf(geo);
    expect([a, b, c, d].map((n) => Math.round(n * 1e5) / 1e5)).toEqual([0, 1, -2, 0]);
  });

  it('leaves the uvs alone for no turn', () => {
    const geo = geometry([1, 0, 0.5, 2]);
    turnUv(geo, 0);
    expect(uvsOf(geo)).toEqual([1, 0, 0.5, 2]);
  });

  it('keeps the distance from the origin, and a half turn flips the sign', () => {
    const geo = geometry([3, 4]);
    turnUv(geo, 37);
    const [u, v] = uvsOf(geo);
    expect(Math.hypot(u, v)).toBeCloseTo(5, 4);
    const flip = geometry([3, 4]);
    turnUv(flip, 180);
    expect(uvsOf(flip).map((n) => Math.round(n * 1e4) / 1e4)).toEqual([-3, -4]);
  });
});
