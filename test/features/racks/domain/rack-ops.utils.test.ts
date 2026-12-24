import { describe, expect, it } from 'vitest';
import {
  addGear,
  addManyGear,
  compactRack,
  deleteRack,
  duplicateRack,
  fitSentence,
  mountedIn,
  moveGear,
  nudgeGear,
  removeGear,
  unmountGear,
} from '@/features/racks/domain/rack-ops.utils';
import { checkFit } from '@/features/racks/domain/rack-fit.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const base = (): Plan =>
  syncMounts(
    emptyPlan([
      rackItem('r', 'rk_cab_42u_800x1000', 2, 3, 0, {
        gear: { label: 'Main rack', serial: 'S1' },
        rack: { door: 'binary_sensor.door' },
      }),
      gearItem(
        'a',
        'rg_server_2u',
        { rack: 'r', u: 10 },
        {
          entity: 'device_tracker.srv',
          entities: ['sensor.srv_power'],
          gear: { label: 'Server', serial: 'SN9', asset: 'A1' },
        },
      ),
      gearItem('b', 'rg_switch_24', { rack: 'r', u: 20 }),
    ]),
  );
const find = (p: Plan, id: string) => p.items.find((i) => i.id === id)!;

describe('add, move, nudge, remove', () => {
  it('adds a new piece where it fits, derived from the rack, and refuses where it does not', () => {
    const r = addGear(base(), 'r', 'rg_switch_16', { u: 30 })!;
    expect(find(r.plan, r.id).mount).toEqual({ rack: 'r', u: 30 });
    expect(addGear(base(), 'r', 'rg_switch_16', { u: 11 })).toBeNull();
    expect(addGear(base(), 'nope', 'rg_switch_16', { u: 1 })).toBeNull();
    expect(addGear(base(), 'r', 'ap_extractor_fan', { u: 1 })).toBeNull();
  });

  it('moves a piece, refuses a clash and answers the same plan for no change', () => {
    const p = base();
    expect(find(moveGear(p, 'a', { u: 14 })!, 'a').mount?.u).toBe(14);
    expect(moveGear(p, 'a', { u: 20 })).toBeNull();
    expect(moveGear(p, 'a', { u: 10 })).toBe(p);
    expect(nudgeGear(p, 'a', 1)).not.toBeNull();
    expect(find(nudgeGear(p, 'a', -1)!, 'a').mount?.u).toBe(9);
    expect(nudgeGear(p, 'b', 23)).toBeNull();
  });

  it('flips a piece to the rear when the rear is free and keeps the face out of an unset mount', () => {
    const flipped = syncMounts(moveGear(base(), 'b', { face: 'rear' })!);
    expect(find(flipped, 'b').mount?.face).toBe('rear');
    expect(find(flipped, 'b').rot).toBe(180);
  });

  it('removes a mounted piece only', () => {
    const p = base();
    expect(removeGear(p, 'a')!.items.map((i) => i.id)).toEqual(['r', 'b']);
    expect(removeGear(p, 'r')).toBeNull();
  });

  it('explains a refusal in a sentence', () => {
    const r = checkFit(find(base(), 'r'), base().items, 'rg_server_1u', { rack: 'r', u: 10 });
    expect(fitSentence(r)).toMatch(/already there/i);
    expect(fitSentence({ ok: true })).toBe('');
  });
});

describe('leaving the rack', () => {
  it('sets a piece on the floor in front of the rack when unmounted, keeping its links', () => {
    const p = unmountGear(base(), 'a')!;
    const a = find(p, 'a');
    expect(a.mount).toBeUndefined();
    expect(a.elev).toBeUndefined();
    expect(a.y).toBeGreaterThan(3 + 0.5); // in front of an unturned rack: plan +y
    expect(a.entity).toBe('device_tracker.srv');
  });

  it('deletes a rack and either frees or removes its equipment', () => {
    const freed = deleteRack(base(), 'r', 'unmount')!;
    expect(freed.items.map((i) => i.id).sort()).toEqual(['a', 'b']);
    expect(freed.items.every((i) => !i.mount)).toBe(true);
    expect(deleteRack(base(), 'r', 'delete')!.items).toEqual([]);
    expect(deleteRack(base(), 'zz', 'delete')).toBeNull();
  });
});

describe('duplicate', () => {
  it('copies the rack with its equipment, fresh ids, labels kept, nothing that drives a device or identifies one', () => {
    const { plan, id } = duplicateRack(base(), 'r')!;
    const copy = find(plan, id);
    expect(copy.x).toBeGreaterThan(2);
    expect(copy.rack).toBeUndefined();
    expect(copy.gear).toEqual({ label: 'Main rack' });
    const kids = mountedIn(plan, id);
    expect(kids).toHaveLength(2);
    expect(kids.map((k) => k.id)).not.toContain('a');
    const srv = kids.find((k) => k.kind === 'rg_server_2u')!;
    expect(srv.entity).toBeUndefined();
    expect(srv.entities).toBeUndefined();
    expect(srv.gear).toEqual({ label: 'Server' });
    expect(srv.mount).toEqual({ rack: id, u: 10 });
    expect(mountedIn(plan, 'r')).toHaveLength(2); // the original keeps its own
    expect(find(syncMounts(plan), srv.id).x).toBeCloseTo(copy.x, 3);
  });
});

describe('fill and compact', () => {
  it('places a list top-down into free rows and reports what did not fit', () => {
    const r = addManyGear(
      base(),
      'r',
      [{ kind: 'rg_server_4u' }, { kind: 'rg_switch_8' }, { kind: 'rg_switch_half_8' }],
      { fromTop: true },
    );
    expect(r.left).toEqual([]);
    const placed = r.ids.map((id) => find(r.plan, id).mount!);
    expect(placed[0].u).toBe(39);
    expect(placed[1].u).toBe(38);
    expect(placed[2]).toMatchObject({ u: 37, slot: 0 });
    const toomany = addManyGear(emptyPlan([rackItem('m', 'rk_mini_6u')]), 'm', [
      { kind: 'rg_switch_24' },
      { kind: 'rg_switch_10_8' },
    ]);
    expect(toomany.left).toEqual([0]);
    expect(toomany.ids).toHaveLength(1);
  });

  it('lets one piece ask for the lowest free rows (a UPS) while the rest fill from the top', () => {
    const r = addManyGear(emptyPlan([rackItem('m', 'rk_cab_42u_800x1000')]), 'm', [
      { kind: 'rg_server_2u' },
      { kind: 'rg_ups_2u', fromTop: false },
      { kind: 'rg_switch_24' },
    ]);
    const u = r.ids.map((id) => find(r.plan, id).mount?.u);
    expect(u).toEqual([41, 1, 40]);
  });

  it('closes the gaps in one commit', () => {
    const p = compactRack(base(), 'r', 'front', 'down')!;
    expect(find(p, 'a').mount?.u).toBe(1);
    expect(find(p, 'b').mount?.u).toBe(3);
    expect(compactRack(p, 'r', 'front', 'down')).toBeNull();
  });
});
