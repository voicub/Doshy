import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import {
  offSurface,
  perchElev,
  rayPerch,
  surfaceTop,
} from '@/features/plan-editor/domain/perch.utils';
import { ghostAt } from '@/features/plan-editor/domain/place.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const box = (y: number, w: number, d: number, h: number): Def['parts'][number] => ({
  p: [0, y, 0],
  s: [w, h, d],
  c: '#888',
});
const TOP: Def = {
  label: 'Test counter',
  brand: 'Generic',
  cat: 'Kitchen & dining',
  w: 0.6,
  d: 0.6,
  h: 0.9,
  parts: [box(0.4, 0.6, 0.6, 0.8), box(0.85, 0.6, 0.6, 0.1)],
};
const PERCH: Def = {
  ...TOP,
  label: 'Test hob',
  w: 0.4,
  d: 0.4,
  h: 0.05,
  perch: true,
  parts: [box(0.025, 0.4, 0.4, 0.05)],
};

beforeAll(() => {
  CATALOG.zz_counter = TOP;
  CATALOG.zz_hob = PERCH;
});
afterAll(() => {
  delete CATALOG.zz_counter;
  delete CATALOG.zz_hob;
});

const counter = (over = {}) =>
  makeItem({ id: 'c', kind: 'zz_counter', x: 2, y: 2, w: 0.6, d: 0.6, h: 0.9, ...over });
const L = (plan = makePlan()) => levelIdOf(plan, makeItem());

describe('surfaceTop', () => {
  it('is the top of the highest part that covers the footprint', () => {
    expect(surfaceTop(TOP)).toBeCloseTo(0.9);
  });

  it('ignores parts too small to be a surface (a rail, a backrest) and gives null when none is left', () => {
    const lamp: Def = { ...TOP, parts: [box(0.5, 0.05, 0.05, 1)] };
    expect(surfaceTop(lamp)).toBeNull();
  });

  it('ignores detail trims and rotated parts', () => {
    const odd: Def = {
      ...TOP,
      parts: [
        box(0.4, 0.6, 0.6, 0.8),
        { ...box(2, 0.6, 0.6, 0.1), detail: 1 },
        { ...box(3, 0.6, 0.6, 0.1), r: [0, 0, 0.2] },
      ],
    };
    expect(surfaceTop(odd)).toBeCloseTo(0.8);
  });
});

describe('perchElev', () => {
  it('is the top of the piece under the point and null beside it', () => {
    const plan = makePlan({ items: [counter()] });
    expect(perchElev(plan, L(plan), { x: 2.2, y: 1.8 })).toBeCloseTo(0.9);
    expect(perchElev(plan, L(plan), { x: 2.4, y: 2 })).toBeNull();
  });

  it('follows the support turned, lifted and resized', () => {
    const turned = makePlan({ items: [counter({ w: 1.2, d: 0.2, rot: 90, elev: 0.1, h: 1.8 })] });
    expect(perchElev(turned, L(turned), { x: 2, y: 2.5 })).toBeCloseTo(0.1 + 1.8);
    expect(perchElev(turned, L(turned), { x: 2.4, y: 2 })).toBeNull();
  });

  it('takes the highest of several pieces (a mug on a tray on a counter)', () => {
    const tray = makeItem({
      id: 't',
      kind: 'zz_counter',
      x: 2,
      y: 2,
      w: 0.3,
      d: 0.3,
      h: 0.9,
      elev: 0.9,
    });
    const plan = makePlan({ items: [counter(), tray] });
    expect(perchElev(plan, L(plan), { x: 2, y: 2 })).toBeCloseTo(1.8);
  });

  it('never rests on itself, a wall piece, a rug, a ceiling light or a piece of another level', () => {
    CATALOG.zz_wallcab = { ...TOP, wall: true };
    CATALOG.zz_rug = { ...TOP, h: 0.02, parts: [box(0.01, 0.6, 0.6, 0.02)] };
    try {
      const items = [
        counter({ id: 'self' }),
        makeItem({ id: 'w', kind: 'zz_wallcab', x: 5, y: 5, w: 0.6, d: 0.6, h: 0.9 }),
        makeItem({ id: 'r', kind: 'zz_rug', x: 6, y: 6, w: 0.6, d: 0.6, h: 0.02 }),
        makeItem({ id: 'u', kind: 'zz_counter', x: 7, y: 7, w: 0.6, d: 0.6, h: 0.9, level: 'up' }),
      ];
      const plan = makePlan({
        items,
        levels: [
          { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
          { id: 'up', name: 'Up', elevation: 2.78, height: 2.78 },
        ],
      });
      const lv = 'L0';
      expect(perchElev(plan, lv, { x: 2, y: 2 }, 'self')).toBeNull();
      expect(perchElev(plan, lv, { x: 5, y: 5 })).toBeNull();
      expect(perchElev(plan, lv, { x: 6, y: 6 })).toBeNull();
      expect(perchElev(plan, lv, { x: 7, y: 7 })).toBeNull();
    } finally {
      delete CATALOG.zz_wallcab;
      delete CATALOG.zz_rug;
    }
  });
});

describe('ghostAt for a piece that perches', () => {
  it('lands on the counter top, stays on the floor beside it and with Alt (snap off)', () => {
    const plan = makePlan({ items: [counter()] });
    const lv = L(plan);
    expect(ghostAt('zz_hob', { x: 2, y: 2 }, 0, plan, lv, true, [])?.elev).toBeCloseTo(0.9);
    expect(ghostAt('zz_hob', { x: 4, y: 4 }, 0, plan, lv, true, [])?.elev).toBeUndefined();
    expect(ghostAt('zz_hob', { x: 2, y: 2 }, 0, plan, lv, false, [])?.elev).toBeUndefined();
  });

  it('does not lift a piece that does not perch', () => {
    const plan = makePlan({ items: [counter()] });
    expect(ghostAt('ektorp', { x: 2, y: 2 }, 0, plan, L(plan), true, [])?.elev).toBeUndefined();
  });
});

describe('rayPerch', () => {
  // an isometric-style ray: it passes over (2, 0.9, 2) heading down and away
  const ray = (x: number, y: number, z: number) => ({
    o: { x: x + 3, y: y + 3, z: z + 3 },
    d: { x: -1, y: -1, z: -1 },
  });

  it('meets the top of the counter the pointer is over, not the floor behind it', () => {
    const plan = makePlan({ items: [counter()] });
    const hit = rayPerch(plan, L(plan), ray(2.1, 0.9, 1.9));
    expect(hit?.elev).toBeCloseTo(0.9);
    expect(hit?.x).toBeCloseTo(2.1);
    expect(hit?.y).toBeCloseTo(1.9);
    // the same pixel reaches the floor 0.9 m further along the view
    expect(perchElev(plan, L(plan), { x: 1.2, y: 1.0 })).toBeNull();
  });

  it('is null when the ray misses every top, points up, or the only top is the piece itself', () => {
    const plan = makePlan({ items: [counter()] });
    expect(rayPerch(plan, L(plan), ray(3.5, 0.9, 3.5))).toBeNull();
    expect(
      rayPerch(plan, L(plan), { o: { x: 2, y: 1, z: 2 }, d: { x: 0, y: 1, z: 0 } }),
    ).toBeNull();
    expect(rayPerch(plan, L(plan), ray(2, 0.9, 2), 'c')).toBeNull();
  });

  it('takes the nearest top along the ray (a tray on the counter wins over the counter)', () => {
    const tray = makeItem({
      id: 't',
      kind: 'zz_counter',
      x: 2,
      y: 2,
      w: 0.3,
      d: 0.3,
      h: 0.9,
      elev: 0.9,
    });
    const plan = makePlan({ items: [counter(), tray] });
    expect(rayPerch(plan, L(plan), ray(2, 1.8, 2))?.elev).toBeCloseTo(1.8);
  });
});

describe('offSurface', () => {
  it('drops a piece that was riding a surface to the floor and keeps a height the user gave it', () => {
    const plan = makePlan({ items: [counter()] });
    const riding = makeItem({
      id: 'h',
      kind: 'zz_hob',
      x: 2,
      y: 2,
      w: 0.4,
      d: 0.4,
      h: 0.05,
      elev: 0.9,
    });
    expect(offSurface(plan, riding)).toBe(0);
    const floating = { ...riding, x: 4, y: 4, elev: 1.5 };
    expect(offSurface(plan, floating)).toBe(1.5);
    expect(offSurface(plan, { ...riding, x: 4, y: 4, elev: undefined })).toBe(0);
    // centre slid just past the edge of the counter, but the piece still reaches over it: still riding
    expect(offSurface(plan, { ...riding, x: 2, y: 2.4 })).toBe(0);
  });
});

describe('a tilted piece', () => {
  it('supports nothing once it has more than 2 degrees of pitch or roll, and still does at 2', () => {
    const flat = makePlan({ items: [counter({ rx: 2 })] });
    expect(perchElev(flat, L(flat), { x: 2.1, y: 2 })).toBeCloseTo(0.9);
    for (const tilt of [{ rx: 2.5 }, { rz: -3 }]) {
      const plan = makePlan({ items: [counter(tilt)] });
      expect(perchElev(plan, L(plan), { x: 2.1, y: 2 })).toBeNull();
    }
  });

  it('can itself perch on a flat support', () => {
    const plan = makePlan({ items: [counter()] });
    expect(perchElev(plan, L(plan), { x: 2.1, y: 2 }, 'a-tilted-hob')).toBeCloseTo(0.9);
  });
});
