import { describe, expect, it } from 'vitest';
import { emptyBatch, strand } from '@/features/vegetation/domain/season-decor-batch.utils';

describe('emptyBatch', () => {
  it('starts with no pieces and the given wire colour', () => {
    const b = emptyBatch('#ff0000');
    expect(b.wireColor).toBe('#ff0000');
    for (const group of [
      b.boxes,
      b.cones,
      b.spheres,
      b.tori,
      b.bulbs,
      b.glowBoxes,
      b.pools,
      b.wire,
    ])
      expect(group).toEqual([]);
  });

  it('gives each batch its own lists', () => {
    const a = emptyBatch();
    const b = emptyBatch();
    a.boxes.push({ p: [0, 0, 0], s: [1, 1, 1], c: '#fff' });
    expect(b.boxes).toHaveLength(0);
  });
});

describe('strand', () => {
  const colors = ['#aaa', '#bbb', '#ccc'];

  it('hangs bulbs from end to end and joins them with wire', () => {
    const b = emptyBatch();
    strand(b, [0, 2, 0], [1.7, 2, 0], { colors, step: 0.17 });
    expect(b.bulbs).toHaveLength(11); // 10 steps, both ends
    expect(b.wire).toHaveLength(20); // a pair of points per segment
    expect(b.bulbs[0].p).toEqual([0, 2, 0]);
    expect(b.bulbs[10].p[0]).toBeCloseTo(1.7, 9);
  });

  it('sags in the middle and not at the ends', () => {
    const b = emptyBatch();
    strand(b, [0, 2, 0], [2, 2, 0], { colors, sag: 0.1 });
    const ys = b.bulbs.map((x) => x.p[1]);
    expect(ys[0]).toBe(2);
    expect(ys[ys.length - 1]).toBe(2);
    expect(Math.min(...ys)).toBeCloseTo(1.9, 2);
  });

  it('cycles the colours along the string, shifted by the phase', () => {
    const b = emptyBatch();
    strand(b, [0, 0, 0], [1, 0, 0], { colors, phase: 1 });
    expect(b.bulbs.slice(0, 4).map((x) => x.c)).toEqual(['#bbb', '#ccc', '#aaa', '#bbb']);
  });

  it('is never shorter than two segments and carries the glow settings', () => {
    const b = emptyBatch();
    strand(b, [0, 0, 0], [0, 0, 0], { colors, e: 3, tw: 0.2, r: 0.05 });
    expect(b.bulbs).toHaveLength(3);
    expect(b.bulbs[0]).toMatchObject({ e: 3, tw: 0.2, s: [0.05, 0.05, 0.05] });
  });
});
