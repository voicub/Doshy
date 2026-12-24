import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duplicateItem } from '@/features/plan-editor/application/item-ops.service';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { useRackDelete } from '@/features/racks/application/rack-delete.store';
import { deleteRack, moveGear } from '@/features/racks/domain/rack-ops.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const RACK = 'rk_cab_42u_800x1000';

function homelab(): Plan {
  return syncMounts(
    emptyPlan([
      rackItem('rack', RACK, 2, 3),
      gearItem('udm', 'rg_router_1u', { rack: 'rack', u: 42 }, { entity: 'switch.udm' }),
      gearItem('sw', 'rg_switch_24_poe', { rack: 'rack', u: 41 }, { entity: 'switch.sw' }),
      gearItem('nas', 'rg_nas_2u_8bay', { rack: 'rack', u: 38 }, { entity: 'switch.nas' }),
      gearItem('ubu', 'rg_server_1u', { rack: 'rack', u: 36 }),
      gearItem('ups', 'rg_ups_2u', { rack: 'rack', u: 1 }),
    ]),
  );
}

/** The plan store holding `plan` with no history (the starter flat is never what a test works on). */
function load(plan: Plan = homelab()) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan });
  return { get: () => useStore.getState() };
}
const find = (plan: Plan, id: string): Item => plan.items.find((i) => i.id === id) as Item;

describe('plan store with a rack', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('one editPlan(moveGear) is one undo step and undo puts the equipment back', () => {
    const { get } = load();
    const before = get().plan;

    get().editPlan((p) => moveGear(p, 'nas', { u: 10 }) ?? p);

    expect(get().past).toHaveLength(1);
    expect(find(get().plan, 'nas').mount?.u).toBe(10);
    expect(find(get().plan, 'nas').elev).toBeLessThan(find(before, 'nas').elev ?? 0);

    get().undo();

    expect(get().plan).toBe(before);
    expect(find(get().plan, 'nas').mount?.u).toBe(38);
    expect(find(get().plan, 'nas').elev).toBe(find(before, 'nas').elev);
  });

  it('a refused move changes nothing and adds no undo step', () => {
    const { get } = load();

    get().editPlan((p) => moveGear(p, 'nas', { u: 42 }) ?? p); // the router is there

    expect(get().past).toHaveLength(0);
    expect(find(get().plan, 'nas').mount?.u).toBe(38);
  });

  it('moving and turning a rack carries its equipment in the same commit', () => {
    const { get } = load();

    get().patch('item', 'rack', { x: 5, y: 1, rot: 90 });

    const rack = find(get().plan, 'rack');
    expect([rack.x, rack.y, rack.rot]).toEqual([5, 1, 90]);
    for (const id of ['udm', 'sw', 'nas', 'ubu', 'ups']) {
      const it = find(get().plan, id);
      expect(it.mount?.rack).toBe('rack');
      expect(Math.hypot(it.x - 5, it.y - 1), id).toBeLessThan(0.6);
      expect(it.rot, id).toBe(90);
    }
    expect(get().past).toHaveLength(1);
    get().undo();
    expect(find(get().plan, 'udm').x).toBeCloseTo(find(homelab(), 'udm').x, 6);
  });

  it('a rack always has its own size: a typed size is put back', () => {
    const { get } = load();
    const own = find(get().plan, 'rack');

    get().patch('item', 'rack', { w: 3, d: 3, h: 3 });

    expect(find(get().plan, 'rack')).toMatchObject({ w: own.w, d: own.d, h: own.h });
  });

  it('removing a rack sets its equipment on the floor, still linked, in front of it', () => {
    const { get } = load();

    get().remove('item', 'rack');
    expect(useRackDelete.getState().id).toBe('rack'); // a rack that holds equipment asks first
    expect(get().plan.items.some((i) => i.id === 'rack')).toBe(true);
    useRackDelete.setState({ id: null });
    get().editPlan((p) => deleteRack(p, 'rack', 'unmount') ?? p); // what the dialog's Unmount all does

    expect(get().plan.items.some((i) => i.id === 'rack')).toBe(false);
    expect(get().plan.items).toHaveLength(5);
    for (const it of get().plan.items) {
      expect(it.mount, it.id).toBeUndefined();
      expect(it.elev, it.id).toBeUndefined();
    }
    expect(find(get().plan, 'udm').entity).toBe('switch.udm');
    expect(get().past).toHaveLength(1);
    get().undo();
    expect(find(get().plan, 'udm').mount).toEqual({ rack: 'rack', u: 42 });
  });

  it('a piece whose rack is gone from a loaded plan becomes a floor piece where it stood', () => {
    const { get } = load();
    const stood = find(get().plan, 'sw');

    get().setPlan({ ...get().plan, items: get().plan.items.filter((i) => i.id !== 'rack') });

    const it = find(get().plan, 'sw');
    expect(it.mount).toBeUndefined();
    expect([it.x, it.y]).toEqual([stood.x, stood.y]);
  });

  it('removing one mounted piece leaves the rest in place', () => {
    const { get } = load();

    get().remove('item', 'nas');

    expect(get().plan.items.map((i) => i.id)).toEqual(['rack', 'udm', 'sw', 'ubu', 'ups']);
    expect(find(get().plan, 'sw').mount).toEqual({ rack: 'rack', u: 41 });
  });

  it('duplicating a rack copies its equipment without links as one undo step, the copy selected', () => {
    const { get } = load();
    useStore.setState({ view: 'furniture' }); // the copy is picked in the view that edits furniture

    duplicateItem(find(get().plan, 'rack'));

    const racks = get().plan.items.filter((i) => i.kind === RACK);
    expect(racks).toHaveLength(2);
    const copy = racks.find((r) => r.id !== 'rack') as Item;
    const kids = get().plan.items.filter((i) => i.mount?.rack === copy.id);
    expect(kids).toHaveLength(5);
    expect(kids.every((k) => !k.entity)).toBe(true);
    expect(get().sel).toEqual({ type: 'item', id: copy.id });
    expect(get().past).toHaveLength(1);
    get().undo();
    expect(get().plan.items).toHaveLength(6);
  });

  it('duplicating a mounted piece takes the first free place of its rack, without its link', () => {
    const { get } = load();

    duplicateItem(find(get().plan, 'udm'));

    const copies = get().plan.items.filter((i) => i.kind === 'rg_router_1u' && i.id !== 'udm');
    expect(copies).toHaveLength(1);
    expect(copies[0].mount).toEqual({ rack: 'rack', u: 3 });
    expect(copies[0].entity).toBeUndefined();
    expect(get().past).toHaveLength(1);
  });

  it('duplicating a piece of a full rack leaves a floor copy, not floating in the air', () => {
    const rack = rackItem('mini', 'rk_cab_12u_600x600', 1, 1);
    const rows = Array.from({ length: 12 }, (_, i) =>
      gearItem(`g${i}`, 'rg_blank_1u', { rack: 'mini', u: i + 1 }),
    );
    const { get } = load(syncMounts(emptyPlan([rack, ...rows])));

    duplicateItem(find(get().plan, 'g3'));

    const extra = get().plan.items.filter((i) => i.kind === 'rg_blank_1u' && !/^g\d+$/.test(i.id)); // a random new id may start with g
    expect(extra).toHaveLength(1);
    expect(extra[0].mount).toBeUndefined();
    expect(extra[0].elev).toBeUndefined();
  });
});
