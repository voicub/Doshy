import { describe, expect, it } from 'vitest';
import { CATALOG, type Part } from '@/features/catalog/domain/catalog.utils';
import { searchKinds } from '@/features/catalog/domain/catalog-search.utils';
import { perchElev, surfaceTop } from '@/features/plan-editor/domain/perch.utils';
import {
  canSeparate,
  splitAllComposites,
  splitComposite,
} from '@/features/plan-editor/domain/split-composite.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const OFFERED = [
  'lv_kallso_bench_frame',
  'lv_kallso_shoe_storage',
  'lv_kallso_seat_pad',
  'lv_shoes_pair_black',
  'lv_hall_drawer_unit_grey',
  'lv_kallso_hat_rack',
];
const COMPOSITES = [
  'lv_hall_bench',
  'lv_hall_bench_empty',
  'lv_coat_wall',
  'lv_coat_wall_empty',
  'lv_kallso_bench',
];
const r3 = (n: number) => Math.round(n * 1e3) / 1e3;

/** Every part of the items in plan space (items unturned): the size, colour, shape and turn as a key, and where it stands. */
const parts = (items: Pick<Item, 'kind' | 'x' | 'y' | 'elev'>[]) =>
  items.flatMap((it) =>
    CATALOG[it.kind].parts.map((p: Part) => ({
      key: [...p.s.map(r3), p.c, p.shape ?? 'box', JSON.stringify((p.r ?? [0, 0, 0]).map(r3))].join(
        ' ',
      ),
      at: [p.p[0] + it.x, p.p[1] + (it.elev ?? 0), p.p[2] + it.y],
    })),
  );

const EPS = 2e-3; // the editor rounds an offset to the millimetre

/** Parts of `a` that have no part of `b` with the same key within EPS (and the other way round): empty when the two sets look the same. */
const lookDiff = (a: Parameters<typeof parts>[0], b: Parameters<typeof parts>[0]): string[] => {
  const left = parts(b);
  const bad: string[] = [];
  for (const w of parts(a)) {
    const at = left.findIndex(
      (p) => p.key === w.key && p.at.every((n, i) => Math.abs(n - w.at[i]) < EPS),
    );
    if (at < 0) bad.push(`${w.key} at ${w.at.map(r3)} is not in the other set`);
    else left.splice(at, 1);
  }
  return [...bad, ...left.map((p) => `${p.key} at ${p.at.map(r3)} is extra`)];
};

const placed = (kind: string, over: Partial<Item> = {}) => {
  const d = CATALOG[kind];
  return makeItem({ id: 'x', kind, x: 3, y: 2, rot: 0, w: d.w, d: d.d, h: d.h, ...over });
};

describe('KALLSÖ hall pieces', () => {
  it('keeps every kind id the saved plans use, and the first round of the split as it shipped', () => {
    for (const k of [
      ...COMPOSITES,
      'lv_hall_bench_pad_a',
      'lv_hall_bench_pad_b',
      'lv_hall_bench_pad_c',
      'lv_hall_bench_shoe',
      'lv_coat_wall_coat_green',
      'lv_coat_wall_coat_navy',
      'lv_kallso_hat_rack',
    ])
      expect(CATALOG[k], k).toBeDefined();
    const hall = CATALOG.lv_hall_bench;
    const empty = CATALOG.lv_hall_bench_empty;
    expect([empty.w, empty.d]).toEqual([hall.w, hall.d]);
    expect(empty.parts).toEqual(hall.parts.slice(0, 24)); // everything but the three pads and the shoes
    expect(CATALOG.lv_coat_wall_empty.parts).toEqual(CATALOG.lv_coat_wall.parts.slice(0, 36));
  });

  it('hides the composites and offers the separate pieces', () => {
    for (const k of COMPOSITES) expect(CATALOG[k].legacy, k).toBe(true);
    for (const k of OFFERED) expect(CATALOG[k].legacy, k).toBeUndefined();
    for (const k of ['lv_hall_bench_frame', 'lv_hall_bench_shelves', 'lv_coat_wall_rack'])
      expect(CATALOG[k].legacy, k).toBe(true);
    const drawer = Object.keys(CATALOG).filter((k) => !CATALOG[k].legacy);
    const found = searchKinds(CATALOG, drawer, 'kallso');
    expect(found).toEqual(
      expect.arrayContaining([
        'lv_kallso_bench_frame',
        'lv_kallso_shoe_storage',
        'lv_kallso_hat_rack',
        'lv_kallso_seat_pad',
      ]),
    );
    expect(found).not.toContain('lv_hall_bench');
    expect(searchKinds(CATALOG, drawer, 'drawer unit grey')).toContain('lv_hall_drawer_unit_grey');
  });

  it('puts floor furniture on the floor, loose things on what is under them, hat racks on the wall', () => {
    for (const k of ['lv_kallso_bench_frame', 'lv_kallso_shoe_storage', 'lv_hall_drawer_unit_grey'])
      expect(CATALOG[k].perch, k).toBeUndefined();
    for (const k of ['lv_kallso_seat_pad', 'lv_shoes_pair_black', 'lv_hall_bench_pad_a'])
      expect(CATALOG[k].perch, k).toBe(true);
    for (const k of ['lv_kallso_hat_rack', 'lv_coat_wall_rack'])
      expect(CATALOG[k].wall, k).toBe(true);
  });

  it('keeps the IKEA measures: the bench frame is 80 x 38 x 56 cm, the hat rack 80 x 32 cm', () => {
    const f = CATALOG.lv_kallso_bench_frame;
    expect([f.w, f.d, f.h]).toEqual([0.8, 0.38, 0.56]);
    expect([
      CATALOG.lv_kallso_bench.w,
      CATALOG.lv_kallso_bench.d,
      CATALOG.lv_kallso_bench.h,
    ]).toEqual([0.8, 0.38, 0.56]);
    expect([CATALOG.lv_kallso_hat_rack.w, CATALOG.lv_kallso_hat_rack.d]).toEqual([0.8, 0.32]);
    expect(f.label).toMatch(/KALLSÖ/);
    expect(f.label).toMatch(/80 x 38/);
  });

  it('the shoe storage stands between the legs of the bench and under its aprons', () => {
    const frame = CATALOG.lv_kallso_bench_frame;
    const store = CATALOG.lv_kallso_shoe_storage;
    const legs = frame.parts.filter((p) => p.s[1] > 0.4 && Math.abs(p.p[0]) > 0.2);
    expect(legs).toHaveLength(4);
    const inner = Math.min(...legs.map((p) => Math.abs(p.p[0]) - p.s[0] / 2));
    expect(store.w / 2).toBeLessThanOrEqual(inner + 1e-9);
    const apron = frame.parts[1];
    expect(store.h).toBeLessThan(apron.p[1] - apron.s[1] / 2);
    expect(store.d).toBeLessThanOrEqual(frame.d);
  });

  it('things rest on the tops: a pad on the bench seat, shoes on the storage top, a vase on the drawer unit', () => {
    expect(surfaceTop(CATALOG.lv_kallso_bench_frame)).toBeCloseTo(0.56, 3);
    expect(surfaceTop(CATALOG.lv_kallso_shoe_storage)).toBeCloseTo(0.41, 3);
    expect(surfaceTop(CATALOG.lv_hall_drawer_unit_grey)).toBeCloseTo(0.45, 3);
    const plan = makePlan({
      items: [
        placed('lv_kallso_bench_frame', { id: 'bench', x: 2, y: 2 }),
        placed('lv_hall_drawer_unit_grey', { id: 'drawer', x: 3, y: 2 }),
      ],
    });
    const lv = levelIdOf(plan, plan.items[0]);
    expect(perchElev(plan, lv, { x: 2, y: 2 })).toBeCloseTo(0.56, 3);
    expect(perchElev(plan, lv, { x: 3, y: 2 })).toBeCloseTo(0.45, 3);
    expect(perchElev(plan, lv, { x: 4, y: 2 })).toBeNull();
  });

  describe('Separate parts', () => {
    it.each([
      'lv_hall_bench',
      'lv_coat_wall',
      'lv_hall_bench_empty',
      'lv_coat_wall_empty',
      'lv_kallso_bench',
    ])('%s: one step gives final pieces and the same look, part for part', (kind) => {
      expect(canSeparate(kind)).toBe(true);
      const out = splitComposite(makePlan({ items: [placed(kind)] }), 'x');
      const items = out?.items ?? [];
      expect(items.length).toBeGreaterThanOrEqual(2);
      expect(items.some((i) => canSeparate(i.kind))).toBe(false); // no second round needed
      expect(lookDiff(items, [placed(kind)])).toEqual([]);
    });

    it('the hall bench becomes frame, shoe shelves, drawer unit, three pads and two shoes', () => {
      const out = splitComposite(makePlan({ items: [placed('lv_hall_bench')] }), 'x');
      expect(out?.items.map((i) => i.kind)).toEqual([
        'lv_hall_bench_frame',
        'lv_hall_bench_shelves',
        'lv_hall_drawer_unit_grey',
        'lv_hall_bench_pad_a',
        'lv_hall_bench_pad_b',
        'lv_hall_bench_pad_c',
        'lv_hall_bench_shoe',
        'lv_hall_bench_shoe',
      ]);
      const [frame, , drawer] = out!.items;
      expect(frame.id).toBe('x');
      expect(drawer.x).toBeCloseTo(3.4, 2); // at the end of the bench, where the unit stood
      expect(frame.x).toBeCloseTo(2.75, 2);
    });

    it('the hall bench of the owner, stretched to 1.6 m, keeps its pieces over the footprint', () => {
      const out = splitComposite(
        makePlan({ items: [placed('lv_hall_bench', { w: 1.6, d: 0.4, h: 0.56 })] }),
        'x',
      );
      for (const i of out?.items ?? []) expect(Math.abs(i.x - 3)).toBeLessThanOrEqual(0.8 + 0.05);
    });

    it('the pair of hat racks becomes two racks and two coats, all wall pieces', () => {
      const out = splitComposite(makePlan({ items: [placed('lv_coat_wall')] }), 'x');
      expect(out?.items.map((i) => i.kind)).toEqual([
        'lv_coat_wall_rack',
        'lv_coat_wall_rack',
        'lv_coat_wall_coat_green',
        'lv_coat_wall_coat_navy',
      ]);
      expect(out?.items.every((i) => CATALOG[i.kind].wall)).toBe(true);
      const [a, b] = out!.items;
      expect(r3(b.x - a.x)).toBe(0.76);
    });

    it('a plan that was already separated by the first round separates again into the same pieces', () => {
      const direct = splitComposite(makePlan({ items: [placed('lv_hall_bench')] }), 'x')!.items;
      const again = splitComposite(
        makePlan({ items: [placed('lv_hall_bench_empty')] }),
        'x',
      )!.items;
      const kinds = again.map((i) => i.kind);
      expect(kinds).toEqual([
        'lv_hall_bench_frame',
        'lv_hall_bench_shelves',
        'lv_hall_drawer_unit_grey',
      ]);
      for (const i of again) {
        const same = direct.find((d) => d.kind === i.kind);
        expect([i.x, i.y, i.elev]).toEqual([same?.x, same?.y, same?.elev]);
      }
    });

    it('"separate everything" leaves nothing that can still be separated', () => {
      const { plan, count } = splitAllComposites(
        makePlan({
          items: COMPOSITES.map((k, i) => placed(k, { id: `k${i}`, x: 2 + i * 2 })),
        }),
      );
      expect(count).toBe(COMPOSITES.length);
      expect(plan.items.some((i) => canSeparate(i.kind))).toBe(false);
    });

    it('the real bench keeps its frame and gets its shelves as a separate piece', () => {
      const out = splitComposite(makePlan({ items: [placed('lv_kallso_bench')] }), 'x');
      expect(out?.items.map((i) => i.kind)).toEqual([
        'lv_kallso_bench_frame',
        'lv_kallso_bench_shelves',
      ]);
      expect(CATALOG.lv_kallso_bench_frame.parts).toHaveLength(
        CATALOG.lv_kallso_bench.parts.length - 12,
      );
    });
  });
});
