import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { buildWalkWorld } from '@/features/walkthrough/domain/walk-collide.utils';
import { entriesOf } from '@/features/plan-editor/domain/pick-index.utils';
import { perchElev, supportTop } from '@/features/plan-editor/domain/perch.utils';
import { obstacleWalls } from '@/features/plan-editor/domain/placement.utils';
import { addLevelTo } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { moveRoomWithContents } from '@/features/plan-editor/domain/plan-ops-room-move.utils';
import { linkProgress } from '@/features/devices/domain/link-progress.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import {
  cloneInRack,
  entitiesOfItem,
  floorItems,
  unlinkedCopy,
} from '@/features/racks/domain/rack-consumers.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { bindingsOf } from '@/features/twin-sync/domain/twin-index.utils';
import { rebind } from '@/features/twin-sync/domain/twin-fixes.utils';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const RACK = 'rk_cab_42u_800x1000';
const SMALL = 'rk_cab_12u_600x600';

/** A rack with five devices, each linked to a made-up entity. */
function homelab(): Plan {
  return syncMounts(
    emptyPlan([
      rackItem('rack', RACK, 2, 3, 0, {
        gear: { label: 'Homelab', serial: 'SN-1' },
        rack: { door: 'binary_sensor.rack_door' },
      }),
      gearItem(
        'udm',
        'rg_router_1u',
        { rack: 'rack', u: 42 },
        { entity: 'switch.udm', gear: { label: 'UDM Pro', notes: 'secret', asset: 'A-1' } },
      ),
      gearItem(
        'sw',
        'rg_switch_24_poe',
        { rack: 'rack', u: 41 },
        { entity: 'switch.sw', entities: ['sensor.sw_poe'] },
      ),
      gearItem('nas', 'rg_nas_2u_8bay', { rack: 'rack', u: 38 }, { entity: 'switch.nas' }),
      gearItem('ubu', 'rg_server_1u', { rack: 'rack', u: 36 }, { entity: 'switch.ubuntu' }),
      gearItem('ups', 'rg_ups_2u', { rack: 'rack', u: 1 }, { entity: 'sensor.ups' }),
    ]),
  );
}

const find = (plan: Plan, id: string): Item => plan.items.find((i) => i.id === id) as Item;

describe('floorItems', () => {
  it('drops the equipment of racks and keeps the rest', () => {
    const plan = homelab();
    expect(floorItems(plan.items).map((i) => i.id)).toEqual(['rack']);
  });

  it('answers the same array when nothing is mounted', () => {
    const items = [makeItem({ id: 'a' }), makeItem({ id: 'b' })];
    expect(floorItems(items)).toBe(items);
  });
});

describe('entitiesOfItem', () => {
  it('lists the primary entity, the extra ones and a rack door contacts', () => {
    const plan = homelab();
    expect(entitiesOfItem(find(plan, 'sw'))).toEqual(['switch.sw', 'sensor.sw_poe']);
    expect(entitiesOfItem(find(plan, 'rack'))).toEqual(['binary_sensor.rack_door']);
    expect(entitiesOfItem(makeItem())).toEqual([]);
  });
});

describe('unlinkedCopy', () => {
  it('keeps the label only and follows the copy of the rack', () => {
    const plan = homelab();
    const copy = unlinkedCopy(find(plan, 'udm'), new Map([['rack', 'rack2']]));
    expect(copy.gear).toEqual({ label: 'UDM Pro' });
    expect(copy.entities).toBeUndefined();
    expect(copy.mount).toEqual({ rack: 'rack2', u: 42 });
  });

  it('turns a piece into a plain one when its rack was not copied', () => {
    const copy = unlinkedCopy(find(homelab(), 'udm'), new Map());
    expect(copy.mount).toBeUndefined();
  });

  it('drops the door contacts of a rack', () => {
    expect(unlinkedCopy(find(homelab(), 'rack'), new Map()).rack).toBeUndefined();
  });
});

describe('cloneInRack', () => {
  it('copies a rack with its equipment: fresh ids, no entity links, one new plan', () => {
    const plan = homelab();
    const out = cloneInRack(plan, find(plan, 'rack'), { x: 6, y: 1, rot: 90 });
    expect(out).not.toBeNull();
    const next = out!.plan;
    expect(next.items).toHaveLength(plan.items.length * 2);
    const copy = find(next, out!.id);
    expect(copy).toMatchObject({ x: 6, y: 1, rot: 90, kind: RACK });
    const kids = next.items.filter((i) => i.mount?.rack === out!.id);
    expect(kids).toHaveLength(5);
    const old = new Set(plan.items.map((i) => i.id));
    for (const k of kids) {
      expect(old.has(k.id)).toBe(false);
      expect(k.entity).toBeUndefined();
      expect(k.entities).toBeUndefined();
    }
    expect(copy.rack).toBeUndefined();
    expect(copy.gear).toEqual({ label: 'Homelab' });
    expect(kids.find((k) => k.kind === 'rg_router_1u')?.gear).toEqual({ label: 'UDM Pro' });
    expect(plan.items.filter((i) => i.mount?.rack === 'rack')).toHaveLength(5); // the original keeps its own
  });

  it('copies a mounted piece into the first free place of its rack, without links', () => {
    const plan = homelab();
    const out = cloneInRack(plan, find(plan, 'ubu'), { x: 0, y: 0, rot: 0 });
    expect(out).not.toBeNull();
    const copy = find(out!.plan, out!.id);
    expect(copy).toMatchObject({ kind: 'rg_server_1u', mount: { rack: 'rack', u: 3 } });
    expect(copy.entity).toBeUndefined();
  });

  it('answers null for a floor piece and for a piece with no room left', () => {
    expect(cloneInRack(emptyPlan([makeItem()]), makeItem(), { x: 0, y: 0, rot: 0 })).toBeNull();
    const rack = rackItem('mini', SMALL, 1, 1);
    const filler = Array.from({ length: 12 }, (_, i) =>
      gearItem(`g${i}`, 'rg_blank_1u', { rack: 'mini', u: i + 1 }),
    );
    const full = syncMounts(emptyPlan([rack, ...filler]));
    expect(cloneInRack(full, find(full, 'g0'), { x: 0, y: 0, rot: 0 })).toBeNull();
  });
});

describe('floor logic skips rack equipment', () => {
  const ZZ = 'zz_rack_counter';
  const counter: Def = {
    label: 'Test counter',
    brand: 'Generic',
    cat: 'Kitchen & dining',
    w: 0.6,
    d: 0.6,
    h: 0.9,
    parts: [
      { p: [0, 0.4, 0], s: [0.6, 0.8, 0.6], c: '#888' },
      { p: [0, 0.85, 0], s: [0.6, 0.1, 0.6], c: '#888' },
    ],
  };
  beforeAll(() => {
    CATALOG[ZZ] = counter;
  });
  afterAll(() => {
    delete CATALOG[ZZ];
  });

  it('a perching piece never perches onto mounted equipment', () => {
    const floor = makeItem({ id: 'c', kind: ZZ, x: 1, y: 1, w: 0.6, d: 0.6, h: 0.9 });
    const mounted = { ...floor, id: 'm', x: 3, y: 3, mount: { rack: 'rack', u: 1 } };
    const plan = makePlan({ items: [floor, mounted] });
    const level = 'L0';
    expect(supportTop(plan, level, floor)).toBeGreaterThan(0);
    expect(supportTop(plan, level, mounted)).toBeNull();
    expect(perchElev(plan, level, { x: 1, y: 1 })).toBeGreaterThan(0);
    expect(perchElev(plan, level, { x: 3, y: 3 })).toBeNull();
  });

  it('solid overlap checks see the rack, not its equipment', () => {
    const plan = homelab();
    const walls = obstacleWalls(plan.items, { ...CATALOG, rg_router_1u: { solid: true } });
    expect(walls.map((w) => w.id)).toEqual(['solid:rack']);
  });

  it('the 3D pick index lists the rack and leaves the equipment to the rig', () => {
    expect(entriesOf(homelab(), undefined, true).map((e) => e.id)).toEqual(['rack']);
  });

  it('a rack stops a walker and its equipment adds no boxes of its own', () => {
    const plan = { ...homelab(), rooms: [makeRoom({ w: 8, h: 8 })] };
    const world = buildWalkWorld(plan);
    expect(world.levels.get(world.ground ?? world.order[0])?.boxes).toHaveLength(1);
  });

  it('a level copy follows the copied rack and carries no links', () => {
    const plan = { ...homelab(), levels: undefined };
    let n = 0;
    const { plan: out, id } = addLevelTo(plan, { copyFrom: 'L0' }, () => `n${++n}`);
    const here = out.items.filter((i) => i.level === id);
    expect(here).toHaveLength(6);
    const rack = here.find((i) => i.kind === RACK) as Item;
    const kids = here.filter((i) => i.mount);
    expect(kids).toHaveLength(5);
    for (const k of kids) {
      expect(k.mount?.rack).toBe(rack.id);
      expect(k.entity).toBeUndefined();
      expect(k.entities).toBeUndefined();
    }
    expect(rack.rack).toBeUndefined();
    expect(out.items.filter((i) => i.mount?.rack === 'rack')).toHaveLength(5);
  });

  it('moving a room with its contents moves a rack and its equipment once', () => {
    const room = makeRoom({ id: 'r1', w: 6, h: 6 });
    const plan = syncMounts({ ...homelab(), rooms: [room] });
    const moved = syncMounts(moveRoomWithContents(plan, 'r1', 1, 2));
    const rack = find(moved, 'rack');
    expect([rack.x, rack.y]).toEqual([3, 5]);
    const fresh = syncMounts({
      ...plan,
      items: plan.items.map((i) => (i.id === 'rack' ? { ...i, x: 3, y: 5 } : i)),
    });
    for (const it of moved.items) {
      const want = find(fresh, it.id);
      expect(it.x).toBeCloseTo(want.x, 6);
      expect(it.y).toBeCloseTo(want.y, 6);
      expect(it.elev ?? 0).toBeCloseTo(want.elev ?? 0, 6);
    }
  });
});

describe('the Twin and the link counts see rack links', () => {
  const state = (id: string): HAState =>
    ({ entity_id: id, state: 'on', attributes: {} }) as HAState;

  it('bindings carry the primary entity, the extra ones and the door contacts', () => {
    const plan = homelab();
    const found = bindingsOf(plan, () => 'room').map((b) => b.entity);
    expect(found).toEqual(
      expect.arrayContaining([
        'switch.udm',
        'switch.sw',
        'sensor.sw_poe',
        'binary_sensor.rack_door',
        'sensor.ups',
      ]),
    );
    const sw = bindingsOf(plan, () => 'room').find((b) => b.entity === 'switch.sw');
    expect(sw?.mounted).toBe(true);
  });

  it('relinking an extra entity or a door contact rewrites the right field', () => {
    const plan = homelab();
    const extra = rebind(
      plan,
      { site: 'item', id: 'sw', field: 'entities', entity: 'sensor.sw_poe' },
      'sensor.new',
    );
    expect(find(extra, 'sw').entities).toEqual(['sensor.new']);
    const none = rebind(
      plan,
      { site: 'item', id: 'sw', field: 'entities', entity: 'sensor.sw_poe' },
      undefined,
    );
    expect(find(none, 'sw').entities).toBeUndefined();
    const door = rebind(plan, { site: 'item', id: 'rack', field: 'door', key: 'door' }, undefined);
    expect(find(door, 'rack').rack).toBeUndefined();
  });

  it('an entity only an extra link or a door uses is not offered as unlinked', () => {
    const rack = rackItem('rack', RACK, 2, 3, 0, { rack: { door: 'fan.door' } });
    const server = gearItem(
      's',
      'rg_server_1u',
      { rack: 'rack', u: 1 },
      { entity: 'media_player.main', entities: ['light.extra'] },
    );
    const plan = syncMounts(emptyPlan([rack, server]));
    const states = Object.fromEntries(
      ['media_player.main', 'light.extra', 'light.spare', 'fan.door'].map((id) => [id, state(id)]),
    );
    expect(linkProgress(plan, states, {}, []).unlinked).toEqual(['light.spare']);
    const bare = {
      ...plan,
      items: plan.items.map((i) => (i.id === 's' ? { ...i, entities: undefined } : i)),
    };
    expect(linkProgress(bare, states, {}, []).unlinked).toEqual(['light.extra', 'light.spare']);
  });
});
