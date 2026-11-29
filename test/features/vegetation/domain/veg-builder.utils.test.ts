import { describe, expect, it } from 'vitest';
import {
  KIND,
  Mesh,
  card,
  clamp,
  fit,
  lin,
  mix3,
  noise3,
  norm,
  smooth,
} from '@/features/vegetation/domain/veg-builder.utils';
import type { V3 } from '@/core/utils/math-util.utils';

const CARD = { tile: 1, tone: [1, 1, 1] as V3, kind: KIND.broad, r: 0.5, slot: 0 };

describe('vector and colour helpers', () => {
  it('normalises, and leaves the zero vector alone', () => {
    expect(norm([0, 3, 4])).toEqual([0, 0.6, 0.8]);
    expect(norm([0, 0, 0])).toEqual([0, 0, 0]);
  });

  it('mixes, clamps and smooths', () => {
    expect(mix3([0, 0, 0], [2, 4, 6], 0.5)).toEqual([1, 2, 3]);
    expect(clamp(5)).toBe(1);
    expect(clamp(-5, -2, 2)).toBe(-2);
    expect(smooth(0, 1, 0)).toBe(0);
    expect(smooth(0, 1, 1)).toBe(1);
    expect(smooth(0, 1, 0.5)).toBeCloseTo(0.5, 12);
  });

  it('converts sRGB hex to linear rgb', () => {
    expect(lin('#000000')).toEqual([0, 0, 0]);
    expect(lin('#ffffff')).toEqual([1, 1, 1]);
    expect(lin('#808080')[0]).toBeCloseTo(Math.pow(128 / 255, 2.2), 12);
  });

  it('gives smooth value noise in 0..1 that repeats for the same input and moves with the seed', () => {
    for (let i = 0; i < 50; i++) {
      const v = noise3(i * 0.37, i * 0.11, i * 0.73, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(noise3(i * 0.37, i * 0.11, i * 0.73, 3)).toBe(v);
    }
    expect(noise3(1.5, 2.5, 3.5, 0)).not.toBe(noise3(1.5, 2.5, 3.5, 1));
  });
});

describe('Mesh', () => {
  it('counts vertices and sways more at the top and at the rim', () => {
    const m = new Mesh();
    m.H = 4;
    m.R = 2;
    expect(m.sway([0, 0, 0])).toBe(0);
    expect(m.sway([0, 4, 2])).toBeGreaterThan(m.sway([0, 4, 0]));
    expect(m.sway([0, 4, 0])).toBeGreaterThan(m.sway([0, 2, 0]));
    expect(m.reach).toBe(0.88);
    m.H = 10;
    expect(m.reach).toBe(1); // capped for tall trees
  });

  it('turns a card into four vertices, two triangles and typed attributes', () => {
    const m = new Mesh();
    card(m, [0, 1, 0], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 1], CARD);
    expect(m.count).toBe(4);
    expect(m.idx).toEqual([0, 1, 2, 0, 2, 3]);
    const g = m.toGeometry();
    expect(g.getAttribute('position').count).toBe(4);
    expect(g.getAttribute('aPart').itemSize).toBe(4);
    expect(g.getAttribute('uv').itemSize).toBe(2);
    expect(g.index?.count).toBe(6);
    expect(g.boundingBox?.max.y).toBeCloseTo(1.5, 6);
  });

  it('darkens the bottom edge of a card by its base shade', () => {
    const m = new Mesh();
    card(m, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], { ...CARD, base: 0.5 });
    expect(m.col.slice(0, 3)).toEqual([0.5, 0.5, 0.5]); // bottom left
    expect(m.col.slice(6, 9)).toEqual([1, 1, 1]); // top right
  });
});

describe('fit', () => {
  it('scales a geometry to its natural size and keeps the base on the ground', () => {
    const m = new Mesh();
    card(m, [0, 1, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], CARD);
    const g = m.toGeometry();
    fit(g, [4, 6, 2]);
    expect(g.boundingBox?.max.x).toBeCloseTo(2, 6);
    expect(g.boundingBox?.max.y).toBeCloseTo(6, 6);
    expect(g.boundingBox?.min.y).toBeCloseTo(0, 6);
  });
});
