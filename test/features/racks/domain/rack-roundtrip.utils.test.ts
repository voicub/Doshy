import { describe, expect, it } from 'vitest';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { splitPlanFile } from '@/features/plans/domain/plan-file.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { deleteRack, duplicateRack, mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const RACK = 'rk_cab_42u_800x1000';

/** A rack with five devices: names, notes, a serial and asset tag, extra entities and a door contact. */
function homelab(): Plan {
  return syncMounts(
    emptyPlan([
      rackItem('rack', RACK, 2, 3, 90, {
        gear: { label: 'Homelab', notes: 'behind the stairs', serial: 'SN-RACK' },
        rack: {
          door: 'binary_sensor.rack_door',
          rearDoor: 'binary_sensor.rack_rear',
          alertMin: 10,
        },
      }),
      gearItem(
        'udm',
        'rg_router_1u',
        { rack: 'rack', u: 42 },
        { entity: 'switch.udm', gear: { label: 'UDM Pro', notes: 'secret note', asset: 'A-1' } },
      ),
      gearItem(
        'sw',
        'rg_switch_24_poe',
        { rack: 'rack', u: 41 },
        { entity: 'switch.sw', entities: ['sensor.sw_poe'], gear: { serial: 'SN-SW' } },
      ),
      gearItem('nas', 'rg_nas_2u_8bay', { rack: 'rack', u: 38 }, { entity: 'switch.nas' }),
      gearItem(
        'ubu',
        'rg_server_1u',
        { rack: 'rack', u: 36 },
        { entity: 'switch.ubuntu', gear: { label: 'Ubuntu' } },
      ),
      gearItem('ups', 'rg_ups_2u', { rack: 'rack', u: 1 }, { entity: 'sensor.ups' }),
    ]),
  );
}

const find = (plan: Plan, id: string): Item => plan.items.find((i) => i.id === id) as Item;

describe('plan file round trip', () => {
  it('exports and loads a rack with its equipment, links and notes unchanged', () => {
    const plan = homelab();
    const file = JSON.parse(JSON.stringify({ ...plan, custom: [], dashboard: { name: 'Home' } }));

    const { plan: read } = splitPlanFile(file);
    const loaded = migratePlanState({ plan: read }, STARTER_VERSION).plan as Plan;

    expect(loaded.items.map((i) => i.id)).toEqual(plan.items.map((i) => i.id));
    for (const want of plan.items) {
      const got = find(loaded, want.id);
      expect(got.mount, want.id).toEqual(want.mount);
      expect(got.entity, want.id).toEqual(want.entity);
      expect(got.entities, want.id).toEqual(want.entities);
      expect(got.gear, want.id).toEqual(want.gear);
      expect(got.rack, want.id).toEqual(want.rack);
      expect(got.x).toBeCloseTo(want.x, 6);
      expect(got.y).toBeCloseTo(want.y, 6);
      expect(got.elev ?? 0).toBeCloseTo(want.elev ?? 0, 6);
    }
  });

  it('loading puts equipment back where its rack says even when the file moved it', () => {
    const plan = homelab();
    const stale = {
      ...plan,
      items: plan.items.map((i) => (i.mount ? { ...i, x: 99, y: 99, elev: 7 } : i)),
    };
    const loaded = withDesign(stale);
    for (const want of plan.items) expect(find(loaded, want.id).x).toBeCloseTo(want.x, 6);
  });
});

describe('guest link of a plan with a rack', () => {
  const { plan } = guestPlan(JSON.parse(JSON.stringify(homelab())), {
    live: true,
    location: false,
  });

  it('keeps the racks, the mounts and the labels', () => {
    expect(plan.items.map((i) => i.id)).toEqual(['rack', 'udm', 'sw', 'nas', 'ubu', 'ups']);
    expect(find(plan, 'udm').mount).toEqual({ rack: 'rack', u: 42 });
    expect(find(plan, 'udm').gear).toEqual({ label: 'UDM Pro' });
    expect(find(plan, 'rack').gear).toEqual({ label: 'Homelab' });
    expect(find(plan, 'ubu').gear).toEqual({ label: 'Ubuntu' });
  });

  it('carries no extra entities, door contacts, notes, serial or asset tag', () => {
    for (const it of plan.items) {
      expect(it.entities, it.id).toBeUndefined();
      expect(it.rack, it.id).toBeUndefined();
      expect(it.gear?.notes, it.id).toBeUndefined();
      expect(it.gear?.serial, it.id).toBeUndefined();
      expect(it.gear?.asset, it.id).toBeUndefined();
    }
    const text = JSON.stringify(plan);
    for (const secret of [
      'secret note',
      'SN-RACK',
      'SN-SW',
      'A-1',
      'behind the stairs',
      'rack_door',
      'rack_rear',
      'sw_poe',
      'switch.udm',
    ])
      expect(text).not.toContain(secret);
  });

  it('shows nothing live when the link has no live devices', () => {
    const dead = guestPlan(JSON.parse(JSON.stringify(homelab())), { live: false, location: false });
    expect(dead.entities.size).toBe(0);
    for (const it of dead.plan.items) expect(it.entity).toBeUndefined();
  });
});

describe('duplicate and delete a rack', () => {
  it('duplicates a rack with its equipment, fresh ids and no links', () => {
    const plan = homelab();
    const out = duplicateRack(plan, 'rack');
    expect(out).not.toBeNull();
    const copy = find(out!.plan, out!.id);
    const kids = mountedIn(out!.plan, out!.id);
    expect(kids).toHaveLength(5);
    expect(new Set(out!.plan.items.map((i) => i.id)).size).toBe(plan.items.length * 2);
    for (const k of kids) {
      expect(k.entity).toBeUndefined();
      expect(k.entities).toBeUndefined();
      expect(k.gear?.serial).toBeUndefined();
      expect(k.gear?.asset).toBeUndefined();
      expect(k.gear?.notes).toBeUndefined();
    }
    expect(copy.rack).toBeUndefined();
    expect(copy.gear).toEqual({ label: 'Homelab' });
    expect(kids.find((k) => k.kind === 'rg_server_1u')?.gear).toEqual({ label: 'Ubuntu' });
    expect(mountedIn(out!.plan, 'rack')).toHaveLength(5);
  });

  it('deleting with unmount sets the equipment on the floor, in front of where the rack stood', () => {
    const plan = homelab();
    const out = deleteRack(plan, 'rack', 'unmount')!;
    expect(out.items.some((i) => i.id === 'rack')).toBe(false);
    const freed = syncMounts(out).items;
    expect(freed).toHaveLength(5);
    for (const it of freed) {
      expect(it.mount).toBeUndefined();
      expect(it.elev).toBeUndefined();
      expect(it.entity).toBeDefined(); // still linked: the devices live on
      expect(Math.hypot(it.x - 2, it.y - 3)).toBeGreaterThan(0.4);
    }
  });

  it('deleting with delete removes the equipment too', () => {
    const out = deleteRack(homelab(), 'rack', 'delete')!;
    expect(out.items).toEqual([]);
  });
});
