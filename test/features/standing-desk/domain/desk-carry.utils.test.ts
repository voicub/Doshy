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

describe('a group that holds a desk', () => {
  const BOOK = 'it_book_lying_ochre';
  const grouped = (id: string, kind: string, x: number, elev: number, over = {}) =>
    on(id, kind, x, elev, { group: 'g', ...over });
  const idsOf = (plan: Plan, i = 0) =>
    ridersOf(plan, plan.items[i])
      .map((o) => o.id)
      .sort();

  it('rides with it at any elevation, and what stands on those members rides too', () => {
    const stray = SIT + 0.13;
    const unit = { w: 0.36, d: 0.58, h: 0.7 };
    const unitTop = surfaceTop(CATALOG.of_alex_drawers)!;
    expect(unitTop).toBeGreaterThan(0);
    const plan = planOf(
      desk({ group: 'g' }),
      grouped('stray', 'of_alex_drawers', 1.7, stray, unit),
      on('upper', BOOK, 1.7, stray + unitTop), // ungrouped, on the stray unit
      grouped('flat', BOOK, 2.3, SIT),
    );
    expect(idsOf(plan)).toEqual(['flat', 'stray', 'upper']);
    expect(carriersOf(plan).get('stray')).toBe('desk');
    expect(carriersOf(plan).get('upper')).toBe('desk');
  });

  it('leaves an ungrouped piece at the wrong height where it is: the strict rule stands', () => {
    const plan = planOf(desk(), on('stray', BOOK, 1.7, SIT + 0.13));
    expect(idsOf(plan)).toEqual([]);
    const mixed = planOf(desk({ group: 'g' }), on('stray', BOOK, 1.7, SIT + 0.13));
    expect(idsOf(mixed)).toEqual([]); // the group name on the desk alone changes nothing for a piece outside the group
  });

  it('never lifts a member that cannot ride: a wall piece, a ceiling light, a stair', () => {
    const plan = planOf(
      desk({ group: 'g' }),
      grouped('wall', 'of_wall_plant', 1.7, 1.45),
      grouped('lamp', 'ceiling_light', 2.5, 2.4),
      grouped('book', BOOK, 2.3, SIT + 0.13),
    );
    expect(idsOf(plan)).toEqual(['book']);
    const next = setDeskHeightIn(plan, 'desk', 1.1);
    expect(elevOf(next, 'wall')).toBe(1.45);
    expect(elevOf(next, 'lamp')).toBe(2.4);
  });

  it('moves the members by the same distance as the desk top, in one plan, and back down restores them', () => {
    const plan = planOf(
      desk({ group: 'g' }),
      grouped('monitor', 'it_monitor_27_black', 1.6, 0.85),
      grouped('book', BOOK, 2.3, SIT),
      on('chair', 'of_chair_ergo_black', 2, 0),
    );
    const up = setDeskHeightIn(plan, 'desk', 1.1);
    expect(up).not.toBe(plan);
    expect(elevOf(up, 'monitor')).toBeCloseTo(0.85 + (1.1 - SIT), 3);
    expect(elevOf(up, 'book')).toBeCloseTo(1.1, 3);
    expect(elevOf(up, 'chair')).toBe(0);
    const home = setDeskHeightIn(up, 'desk', SIT);
    expect(elevOf(home, 'monitor')).toBeCloseTo(0.85, 3);
    expect(elevOf(home, 'book')).toBeCloseTo(SIT, 3);
  });

  it('gives each of two desks its own strict riders and the loose members to the first desk', () => {
    const plan = planOf(
      desk({ group: 'g' }),
      desk({ id: 'desk2', x: 6, group: 'g' }),
      grouped('a', BOOK, 2.3, SIT),
      grouped('b', BOOK, 6.3, SIT),
      grouped('loose', BOOK, 4, 0.85),
    );
    expect(idsOf(plan, 0)).toEqual(['a', 'loose']);
    expect(idsOf(plan, 1)).toEqual(['b']);
    const map = carriersOf(plan);
    expect([map.get('a'), map.get('b'), map.get('loose')]).toEqual(['desk', 'desk2', 'desk']);
    const second = setDeskHeightIn(plan, 'desk2', 1.1);
    expect(elevOf(second, 'b')).toBeCloseTo(1.1, 3);
    expect(elevOf(second, 'a')).toBe(SIT);
    expect(elevOf(second, 'loose')).toBe(0.85);
    const first = setDeskHeightIn(plan, 'desk', 1.1);
    expect(elevOf(first, 'loose')).toBeCloseTo(0.85 + (1.1 - SIT), 3);
    expect(elevOf(first, 'b')).toBe(SIT);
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

describe('a tilted piece on a desk', () => {
  // a small piece with a real flat top (a book has none)
  const TRAY = Object.keys(CATALOG).find((k) => {
    const d = CATALOG[k];
    return (
      !d.wall &&
      !d.lift &&
      !d.stair &&
      !d.pillar &&
      d.h > 0.15 &&
      d.h < 0.5 &&
      surfaceTop(d) !== null &&
      !/ceiling/.test(k)
    );
  })!;

  it('still rides the desk, but carries nothing of its own', () => {
    const tray = (tilt = {}) =>
      on('a', TRAY, 2.2, SIT, { w: 0.3, d: 0.3, h: CATALOG[TRAY].h, ...tilt });
    const topOf = (p: Plan) =>
      ridersOf(p, p.items[0])
        .map((i) => i.id)
        .sort();
    const carried = (p: Plan) => {
      const a = p.items.find((i) => i.id === 'a')!;
      return SIT + ((surfaceTop(CATALOG[TRAY]) ?? 0) * a.h) / CATALOG[TRAY].h;
    };
    const mugOn = (p: Plan) => on('b', 'it_book_lying_ochre', 2.2, carried(p));
    const upright = planOf(desk(), tray());
    const withMug = (p: Plan) => ({ ...p, items: [...p.items, mugOn(p)] });
    expect(topOf(withMug(upright))).toEqual(['a', 'b']);
    const tilted = planOf(desk(), tray({ rx: 20 }));
    expect(topOf(withMug(tilted))).toEqual(['a']);
    const flat = planOf(desk(), tray({ rz: 2 }));
    expect(topOf(withMug(flat))).toEqual(['a', 'b']);
  });
});
