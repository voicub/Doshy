import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { perchElev, surfaceTop } from '@/features/plan-editor/domain/perch.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import {
  carriersOf,
  ridersOf,
  setDeskHeightIn,
} from '@/features/standing-desk/domain/desk-carry.utils';
import { deskHeight, deskRange } from '@/features/standing-desk/domain/desk-height.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const KIND = 'sd_gen_160x80';
const def = CATALOG[KIND];
const range = deskRange(def)!;
const desk = (over = {}) =>
  makeItem({ id: 'desk', kind: KIND, x: 2, y: 2, w: def.w, d: def.d, h: def.h, ...over });
const on = (id: string, kind: string, x: number, elev: number, over = {}) =>
  makeItem({ id, kind, x, y: 2, w: 0.3, d: 0.2, h: 0.3, elev, ...over });
/** The desk is at its default sitting height, 0.72 m. */
const SIT = 0.72;
const planOf = (...items: Item[]) => makePlan({ items });
const elevOf = (plan: Plan, id: string) => plan.items.find((i) => i.id === id)?.elev ?? 0;

describe('pieces that ride a desk', () => {
  it('are the ones on the desk top: centre over the desk, elevation at its top', () => {
    const plan = planOf(
      desk(),
      on('monitor', 'it_monitor_27_black', 1.6, SIT),
      on('book', 'it_book_lying_ochre', 2.3, SIT),
      on('floor', 'it_book_lying_ochre', 2.3, 0), // under the desk: on the floor
      on('beside', 'it_book_lying_ochre', 3.5, SIT), // same height but off the desk
      on('chair', 'of_chair_ergo_black', 2, 0),
    );
    expect(
      ridersOf(plan, plan.items[0])
        .map((i) => i.id)
        .sort(),
    ).toEqual(['book', 'monitor']);
  });

  it('include what stands on a piece that rides: a book on a book on the desk', () => {
    const lower = on('a', 'it_book_lying_ochre', 2.2, SIT);
    const upperElev = SIT + (surfaceTop(CATALOG.it_book_lying_ochre) ?? 0);
    const plan = planOf(desk(), lower, on('b', 'it_book_lying_ochre', 2.2, upperElev));
    expect(
      ridersOf(plan, plan.items[0])
        .map((i) => i.id)
        .sort(),
    ).toEqual(['a', 'b']);
  });

  it('ignore a piece at the wrong height', () => {
    const plan = planOf(desk(), on('high', 'it_monitor_27_black', 2, SIT + 0.2));
    expect(ridersOf(plan, plan.items[0])).toEqual([]);
  });

  it('map each rider to its desk, the same map back for the same items', () => {
    const plan = planOf(desk(), on('m', 'it_monitor_27_black', 2, SIT));
    const map = carriersOf(plan);
    expect(map.get('m')).toBe('desk');
    expect(map.get('desk')).toBeUndefined();
    expect(carriersOf(plan)).toBe(map);
  });
});

describe('setDeskHeightIn', () => {
  it('sets the height and lifts everything riding the desk by the same distance, in one new plan', () => {
    const plan = planOf(
      desk(),
      on('monitor', 'it_monitor_27_black', 1.6, SIT),
      on('chair', 'of_chair_ergo_black', 2, 0),
    );
    const next = setDeskHeightIn(plan, 'desk', 1.1);
    expect(deskHeight(next.items[0].params, range)).toBe(1.1);
    expect(elevOf(next, 'monitor')).toBeCloseTo(1.1, 3);
    expect(elevOf(next, 'chair')).toBe(0); // chairs do not follow
    expect(plan.items[0].params).toBeUndefined(); // the old plan is untouched
  });

  it('keeps them riding: a second move from the new height lifts them again and back down restores them', () => {
    const plan = planOf(desk(), on('monitor', 'it_monitor_27_black', 1.6, SIT));
    const up = setDeskHeightIn(plan, 'desk', 1.2);
    const down = setDeskHeightIn(up, 'desk', 0.9);
    expect(elevOf(down, 'monitor')).toBeCloseTo(0.9, 3);
    const home = setDeskHeightIn(down, 'desk', SIT);
    expect(elevOf(home, 'monitor')).toBeCloseTo(SIT, 3);
    expect(home.items[0].params).toBeUndefined();
  });

  it('survives a hundred small steps without drifting off the desk', () => {
    let plan = planOf(desk(), on('monitor', 'it_monitor_27_black', 1.6, SIT));
    for (let i = 1; i <= 100; i++) plan = setDeskHeightIn(plan, 'desk', SIT + i * 0.0037);
    expect(ridersOf(plan, plan.items[0]).map((i) => i.id)).toEqual(['monitor']);
    expect(elevOf(plan, 'monitor')).toBeCloseTo(deskHeight(plan.items[0].params, range), 2);
  });

  it('clamps to the range and returns the same plan when nothing changes', () => {
    const plan = planOf(desk(), on('monitor', 'it_monitor_27_black', 1.6, SIT));
    expect(deskHeight(setDeskHeightIn(plan, 'desk', 9).items[0].params, range)).toBe(range.hi);
    expect(setDeskHeightIn(plan, 'desk', SIT)).toBe(plan);
    expect(setDeskHeightIn(plan, 'monitor', 1)).toBe(plan); // not a desk
    expect(setDeskHeightIn(plan, 'nobody', 1)).toBe(plan);
  });

  it('moves a resized desk top by the same share', () => {
    const tall = planOf(
      desk({ h: def.h * 1.5 }),
      on('monitor', 'it_monitor_27_black', 1.6, SIT * 1.5),
    );
    expect(ridersOf(tall, tall.items[0]).map((i) => i.id)).toEqual(['monitor']);
    const next = setDeskHeightIn(tall, 'desk', 1.1);
    expect(elevOf(next, 'monitor')).toBeCloseTo(1.1 * 1.5, 3);
  });
});

describe('placing on a desk', () => {
  it('rests a piece at the top of the desk at the height it is set to', () => {
    const lvl = levelIdOf(makePlan(), makeItem());
    const low = planOf(desk());
    const high = setDeskHeightIn(low, 'desk', 1.2);
    expect(perchElev(low, lvl, { x: 2, y: 2 })).toBeCloseTo(SIT, 3);
    expect(perchElev(high, lvl, { x: 2, y: 2 })).toBeCloseTo(1.2, 3);
  });

  it('leaves the other tall kinds as they were', () => {
    expect(surfaceTop(CATALOG[KIND])).toBeCloseTo(def.lift!.lo, 6);
  });
});
