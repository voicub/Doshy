import { describe, expect, it } from 'vitest';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { MAX_PARTS } from '@/features/catalog/domain/custom-catalog.utils';
import {
  shapeOf,
  startParts,
  withCopy,
  withNewShape,
  withoutPart,
} from '@/features/catalog/domain/parts-edit.utils';

const box = (x: number, w = 1): Part => ({ p: [x, w / 2, 0], s: [w, w, w], c: '#abc' });

describe('parts edit', () => {
  it('opens a builder with one box when the draft has no parts', () => {
    const parts = startParts([]);
    expect(parts).toHaveLength(1);
    expect(shapeOf(parts[0])).toBe('box');
  });

  it('opens a builder with the draft fitted onto the floor', () => {
    const [part] = startParts([box(5)]);
    expect(part.p[0]).toBeCloseTo(0);
    expect(part.p[1] - part.s[1] / 2).toBeCloseTo(0);
  });

  it('puts a new shape just right of the existing parts, on the floor, in the next colour', () => {
    const next = withNewShape([box(0, 1)], 'cyl');
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ shape: 'cyl', s: [0.3, 0.4, 0.3] });
    expect(next[1].p[0]).toBeCloseTo(0.5 + 0.15 + 0.05);
    expect(next[1].p[1]).toBeCloseTo(0.2);
    expect(next[1].c).not.toBe(next[0].c);
  });

  it('starts the first shape of an empty piece at the centre', () => {
    expect(withNewShape([], 'box')[0].p[0]).toBe(0);
  });

  it('refuses to grow past the part limit', () => {
    const full = Array.from({ length: MAX_PARTS }, (_, i) => box(i));
    expect(withNewShape(full, 'box')).toBe(full);
    expect(withCopy(full, 0)).toBe(full);
  });

  it('copies a part nudged aside without sharing its size array', () => {
    const parts = [box(0)];
    const next = withCopy(parts, 0);
    expect(next[1].p).toEqual([0.1, 0.5, 0.1]);
    expect(next[1].s).not.toBe(parts[0].s);
    expect(withCopy(parts, 3)).toBe(parts);
  });

  it('removes a part but never the last one', () => {
    const parts = [box(0), box(2)];
    expect(withoutPart(parts, 0)).toEqual([parts[1]]);
    expect(withoutPart([parts[0]], 0)).toEqual([parts[0]]);
    expect(withoutPart(parts, -1)).toBe(parts);
  });
});
