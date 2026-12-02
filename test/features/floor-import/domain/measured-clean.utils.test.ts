import { describe, expect, it } from 'vitest';
import { cleanWalls, doubleLineShare } from '@/features/floor-import/domain/measured-clean.utils';
import { box, doubled, flat, seg } from '@test/features/floor-import/domain/floor-import.fixture';

describe('cleanWalls', () => {
  it('merges overlapping and touching pieces on one line into one wall', () => {
    const { walls } = cleanWalls([seg(0, 0, 3, 0), seg(2.5, 0.01, 6, -0.01), seg(6.02, 0, 8, 0)]);
    expect(walls).toHaveLength(1);
    expect(Math.abs(walls[0].b.x - walls[0].a.x)).toBeCloseTo(8, 1);
  });

  it('keeps a door gap a gap', () => {
    expect(cleanWalls([seg(0, 0, 3, 0), seg(4, 0, 8, 0)]).walls).toHaveLength(2);
  });

  it('makes nearly level and upright walls exactly level and upright', () => {
    const { walls } = cleanWalls([seg(0, 0, 5, 0.04), seg(5, 0, 5.03, 4)]);
    const flatOne = walls.find((w) => Math.abs(w.b.x - w.a.x) > 1);
    expect(flatOne?.a.y).toBe(flatOne?.b.y);
    const upright = walls.find((w) => Math.abs(w.b.y - w.a.y) > 1);
    expect(upright?.a.x).toBe(upright?.b.x);
  });

  it('meets two walls at the point their lines cross', () => {
    const { walls } = cleanWalls([seg(0, 0, 4.04, 0), seg(4, 0.05, 4, 3)]);
    const [h, v] = [walls.find((w) => w.a.y === w.b.y), walls.find((w) => w.a.x === w.b.x)];
    const corner = [h?.a, h?.b].find((p) => p && Math.abs(p.x - 4) < 0.1);
    const same = [v?.a, v?.b].find((p) => p && Math.abs(p.y) < 0.1);
    expect(corner).toBeDefined();
    expect(same?.x).toBeCloseTo(4, 6);
    expect(same?.y).toBeCloseTo(corner?.y ?? NaN, 6);
  });

  it('ignores a wall with a broken number', () => {
    expect(cleanWalls([seg(0, 0, NaN, 1), seg(0, 0, 4, 0)]).walls).toHaveLength(1);
  });

  it('drops pieces shorter than the minimum', () => {
    expect(cleanWalls([seg(0, 0, 0.05, 0), seg(1, 1, 4, 1)]).walls).toHaveLength(1);
  });

  it('turns two-line walls into single walls only when asked', () => {
    const drawn = doubled(box(0, 0, 4, 3), 0.2);
    expect(cleanWalls(drawn).walls).toHaveLength(8);
    const single = cleanWalls(drawn, { doubleMax: 0.4 }).walls;
    expect(single).toHaveLength(4);
    const xs = single.flatMap((w) => [w.a.x, w.b.x]);
    expect(Math.min(...xs)).toBeCloseTo(0, 2);
    expect(Math.max(...xs)).toBeCloseTo(4, 2);
  });

  it('measures how much of a drawing is drawn as double lines', () => {
    expect(doubleLineShare(doubled(flat().walls, 0.2))).toBeGreaterThan(0.8);
    expect(doubleLineShare(flat().walls)).toBeLessThan(0.1);
  });

  it('copes with a thousand walls', () => {
    const many = Array.from({ length: 1000 }, (_, i) => seg(i * 0.5, i % 7, i * 0.5 + 0.4, i % 7));
    const t = Date.now();
    expect(cleanWalls(many).walls.length).toBeGreaterThan(0);
    expect(Date.now() - t).toBeLessThan(20000);
  });
});
