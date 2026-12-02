import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  areaFor,
  blockOrigin,
  doorEdges,
  packRooms,
  sharedEdges,
  spotInRoom,
  takenBoxes,
} from '@/features/twin-sync/domain/twin-layout.utils';
import { spotOf } from '@/features/twin-sync/domain/twin-kinds.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { item, room } from '@test/features/twin-sync/twin-small.fixture';

const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w - 0.001 &&
  a.x + a.w > b.x + 0.001 &&
  a.y < b.y + b.h - 0.001 &&
  a.y + a.h > b.y + 0.001;

describe('areaFor', () => {
  it('grows with the number of devices between 8 and 40 square metres', () => {
    expect(areaFor(0)).toBe(8);
    expect(areaFor(4)).toBe(14);
    expect(areaFor(100)).toBe(40);
  });
});

describe('packRooms', () => {
  const wants = Array.from({ length: 12 }, (_, i) => ({ key: `r${i}`, area: areaFor(i % 7) }));

  it('fills a rectangle with no overlap and no gap', () => {
    const { rects, w, h } = packRooms(wants);
    expect(rects).toHaveLength(12);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i], rects[j])).toBe(false);
    const total = rects.reduce((n, r) => n + r.w * r.h, 0);
    expect(total).toBeCloseTo(w * h, 0);
  });

  it('keeps every room big enough to walk into and roughly the size it was asked for', () => {
    const { rects } = packRooms(wants);
    for (const r of rects) {
      expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(1.8);
      expect(r.x * 10).toBeCloseTo(Math.round(r.x * 10), 5); // on the 0.1 m grid
    }
    const big = rects.find((r) => r.key === 'r6');
    const small = rects.find((r) => r.key === 'r7');
    expect((big?.w ?? 0) * (big?.h ?? 0)).toBeGreaterThan((small?.w ?? 0) * (small?.h ?? 0));
  });

  it('is the same every time and copes with one room and none', () => {
    expect(packRooms(wants)).toEqual(packRooms([...wants].reverse()));
    expect(packRooms([{ key: 'a', area: 12 }]).rects).toHaveLength(1);
    expect(packRooms([])).toEqual({ rects: [], w: 0, h: 0 });
  });
});

describe('doors between packed rooms', () => {
  it('joins every room with the fewest doors', () => {
    const { rects } = packRooms(
      Array.from({ length: 8 }, (_, i) => ({ key: `r${i}`, area: 10 + i })),
    );
    const edges = sharedEdges(rects);
    const doors = doorEdges(edges);
    expect(doors).toHaveLength(7);
    const seen = new Set(['r0']);
    for (let pass = 0; pass < 8; pass++)
      for (const d of doors) if (seen.has(d.a) !== seen.has(d.b)) (seen.add(d.a), seen.add(d.b));
    expect(seen.size).toBe(8);
  });
});

describe('blockOrigin', () => {
  it('starts at the origin on an empty level and beside the rooms otherwise', () => {
    expect(blockOrigin({ walls: [], openings: [], rooms: [], items: [] }, 'L0')).toEqual({
      x: 0,
      y: 0,
    });
    const plan = {
      walls: [],
      openings: [],
      items: [],
      rooms: [room({ id: 'a', name: 'A', x: 2, y: 3, w: 4, h: 4 })],
    };
    expect(blockOrigin(plan, 'L0')).toEqual({ x: 7.5, y: 3 });
  });
});

describe('spotInRoom', () => {
  const r = room({ id: 'r', name: 'R', x: 0, y: 0, w: 5, h: 4 });

  it('puts hanging pieces in the middle first and the next one beside it', () => {
    const a = spotInRoom(r, 'ceiling_light', []);
    expect(a).toMatchObject({ x: 2.5, y: 2 });
    const plan = {
      walls: [],
      openings: [],
      rooms: [r],
      items: [item({ id: 'a', kind: 'ceiling_light', ...a })],
    };
    const b = spotInRoom(r, 'ceiling_light', takenBoxes(plan, r, 'ceiling'));
    expect(b.x !== a.x || b.y !== a.y).toBe(true);
  });

  it('puts wall pieces against a wall with their back to it', () => {
    const north = spotInRoom(r, 'sn_pir_wall', []);
    expect(north.rot).toBe(0);
    expect(north.y).toBeLessThan(0.2);
    const taken = Array.from({ length: 40 }, () => ({ x0: -1, y0: -1, x1: 6, y1: 0.3 })); // the north wall is full
    const next = spotInRoom(r, 'sn_pir_wall', taken);
    expect([90, 270, 180]).toContain(next.rot);
  });

  it('never leaves the room, however many pieces are put in', () => {
    const plan = { walls: [], openings: [], rooms: [r], items: [] as Item[] };
    for (let n = 0; n < 60; n++) {
      const kind = n % 3 === 0 ? 'ceiling_light' : n % 3 === 1 ? 'sn_contact' : 'floor_lamp';
      const at = spotInRoom(r, kind, takenBoxes(plan, r, spotOf(kind)));
      const def = CATALOG[kind];
      plan.items.push(
        item({ id: `i${n}`, kind, x: at.x, y: at.y, rot: at.rot, w: def.w, d: def.d }),
      );
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x).toBeLessThanOrEqual(5);
      expect(at.y).toBeGreaterThanOrEqual(0);
      expect(at.y).toBeLessThanOrEqual(4);
    }
  });
});
