import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { surfaceTop } from '@/features/plan-editor/domain/perch.utils';
import { membersOf } from '@/features/plans/domain/item-groups.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import {
  attachOnDesk,
  groupDeskWithRiders,
  strandedOn,
} from '@/features/standing-desk/domain/desk-attach.utils';
import { setDeskHeightIn } from '@/features/standing-desk/domain/desk-carry.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const KIND = 'sd_worktop_alex_180x70';
const def = CATALOG[KIND];
const SIT = def.lift!.lo; // 0.725, the default height
const desk = (over = {}) =>
  makeItem({ id: 'desk', kind: KIND, x: 2, y: 2, w: def.w, d: def.d, h: def.h, ...over });
const on = (id: string, kind: string, x: number, elev: number, over = {}) =>
  makeItem({ id, kind, x, y: 2, w: 0.3, d: 0.2, h: 0.3, elev, ...over });
const planOf = (...items: Item[]) => makePlan({ items });
const elevOf = (plan: Plan, id: string) => plan.items.find((i) => i.id === id)?.elev ?? 0;
const deskOf = (plan: Plan) => plan.items.find((i) => i.id === 'desk')!;
const ids = (list: Item[]) => list.map((i) => i.id).sort();

/** The owner's desk: a book that rides, a monitor and an echo dot left at the old top, and things that must stay put. */
const room = (): Plan =>
  planOf(
    desk(),
    on('book', 'it_book_lying_ochre', 1.6, SIT),
    on('monitor', 'it_monitor_27_black', 2, 0.85),
    on('dot', 'echo_dot', 2.4, 0.85),
    on('plant', 'plant', 2.2, 1.45),
    on('tv', 'ap_tv_43_wall', 2.1, 0.85),
    on('drawers', 'of_alex_drawers', 1.4, 0),
    on('chair', 'of_chair_ergo_black', 2, 0),
    on('light', 'ceiling_light', 2, 0.85),
    on('away', 'echo_dot', 5, 0.85),
  );

describe('strandedOn', () => {
  it('lists the monitor and the echo dot at the old top, and nothing that belongs elsewhere', () => {
    const plan = room();
    expect(ids(strandedOn(plan, deskOf(plan)))).toEqual(['dot', 'monitor']);
  });

  it('lists a locked piece, and nothing when the desk is not height adjustable', () => {
    const plan = planOf(desk(), on('monitor', 'it_monitor_27_black', 2, 0.85, { locked: true }));
    expect(ids(strandedOn(plan, deskOf(plan)))).toEqual(['monitor']);
    const table = planOf(on('t', 'of_alex_drawers', 2, 0), on('m', 'echo_dot', 2, 0.7));
    expect(strandedOn(table, table.items[0])).toEqual([]);
  });

  it('does not list what rides already: a book at the top, or a member of the desk group', () => {
    const plan = planOf(
      desk({ group: 'g' }),
      on('book', 'it_book_lying_ochre', 1.6, SIT),
      on('member', 'echo_dot', 2.4, 0.85, { group: 'g' }),
    );
    expect(strandedOn(plan, deskOf(plan))).toEqual([]);
  });
});

describe('attachOnDesk', () => {
  it('puts the stranded pieces on the top and groups the desk, its riders and them', () => {
    const plan = room();
    const next = attachOnDesk(plan, 'desk');
    expect(next).not.toBe(plan);
    expect(elevOf(next, 'monitor')).toBe(SIT);
    expect(elevOf(next, 'dot')).toBe(SIT);
    expect(elevOf(next, 'plant')).toBe(1.45);
    const group = deskOf(next).group!;
    expect(ids(membersOf(next, group))).toEqual(['book', 'desk', 'dot', 'monitor']);
    expect(strandedOn(next, deskOf(next))).toEqual([]);
    expect(plan.items.some((i) => i.group)).toBe(false); // the old plan is untouched
  });

  it('attaches a subset only', () => {
    const plan = room();
    const next = attachOnDesk(plan, 'desk', ['dot']);
    expect(elevOf(next, 'dot')).toBe(SIT);
    expect(elevOf(next, 'monitor')).toBe(0.85);
  });

  it('keeps the desk group id and the members already in it', () => {
    const plan = planOf(
      desk({ group: 'g' }),
      on('lamp', 'of_desk_lamp_small', 1.4, 0, { group: 'g' }),
      on('monitor', 'it_monitor_27_black', 2, 0.85),
    );
    const next = attachOnDesk(plan, 'desk');
    expect(deskOf(next).group).toBe('g');
    expect(ids(membersOf(next, 'g'))).toEqual(['desk', 'lamp', 'monitor']);
  });

  it('puts a piece on the rider whose top it is near, else on the desk', () => {
    const unitTop = SIT + surfaceTop(CATALOG.of_alex_drawers)!;
    const plan = planOf(
      desk(),
      on('unit', 'of_alex_drawers', 1.6, SIT, { w: 0.36, d: 0.58, h: 0.7 }),
      on('dot', 'echo_dot', 1.6, unitTop + 0.015), // a little over the unit
      on('far', 'echo_dot', 2.4, SIT + 0.1), // over the bare desk top
    );
    const next = attachOnDesk(plan, 'desk');
    expect(elevOf(next, 'dot')).toBeCloseTo(unitTop, 3);
    expect(elevOf(next, 'far')).toBe(SIT);
  });

  it('returns the same plan when there is nothing to attach', () => {
    const plan = planOf(desk(), on('book', 'it_book_lying_ochre', 1.6, SIT));
    expect(attachOnDesk(plan, 'desk')).toBe(plan);
    const crowd = room();
    expect(attachOnDesk(crowd, 'desk', ['plant'])).toBe(crowd); // listed pieces only
  });

  it('then the desk lifts all of them together and back', () => {
    const next = attachOnDesk(room(), 'desk');
    const up = setDeskHeightIn(next, 'desk', 1.1);
    for (const id of ['book', 'monitor', 'dot']) expect(elevOf(up, id)).toBeCloseTo(1.1, 3);
    expect(elevOf(up, 'plant')).toBe(1.45);
    expect(elevOf(up, 'chair')).toBe(0);
    const home = setDeskHeightIn(up, 'desk', SIT);
    for (const id of ['book', 'monitor', 'dot']) expect(elevOf(home, id)).toBeCloseTo(SIT, 3);
  });
});

describe('groupDeskWithRiders', () => {
  it('groups the desk with what rides it, and does nothing for a bare desk', () => {
    const plan = planOf(desk(), on('book', 'it_book_lying_ochre', 1.6, SIT));
    const next = groupDeskWithRiders(plan, 'desk');
    expect(ids(membersOf(next, deskOf(next).group!))).toEqual(['book', 'desk']);
    const bare = planOf(desk());
    expect(groupDeskWithRiders(bare, 'desk')).toBe(bare);
  });
});
