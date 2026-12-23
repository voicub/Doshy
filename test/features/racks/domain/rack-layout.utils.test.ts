import { describe, expect, it } from 'vitest';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import {
  cleanEntities,
  cleanGear,
  cleanRackMeta,
  withRacks,
} from '@/features/racks/domain/rack-sanitize.utils';
import { commitPlan } from '@/features/plans/domain/plan-history.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';

const at = (plan: Plan, id: string) => plan.items.find((i) => i.id === id)!;

describe('syncMounts', () => {
  it('derives the position of a mounted piece from its rack and is stable', () => {
    const plan = emptyPlan([
      rackItem('r', 'rk_cab_42u_800x1000', 2, 3),
      gearItem('a', 'rg_server_1u', { rack: 'r', u: 10 }),
    ]);
    const a = syncMounts(plan);
    const g = at(a, 'a');
    expect(g.x).toBeCloseTo(2, 3);
    expect(g.y).toBeGreaterThan(3); // the front of an unturned rack is plan +y
    expect(g.elev).toBeCloseTo(0.1 + 9 * 0.04445 + 0.0004, 3);
    expect(syncMounts(a)).toBe(a); // nothing to change: the same object, so a commit costs nothing
  });

  it('carries the equipment when the rack moves and turns', () => {
    const plan = syncMounts(
      emptyPlan([rackItem('r'), gearItem('a', 'rg_switch_24', { rack: 'r', u: 5 })]),
    );
    const moved = syncMounts({
      ...plan,
      items: plan.items.map((i) => (i.id === 'r' ? { ...i, x: 8, y: 1, rot: 180 } : i)),
    });
    const g = at(moved, 'a');
    expect(g.x).toBeCloseTo(8, 3);
    expect(g.y).toBeLessThan(1); // turned half way: the front looks to plan -y
    expect(g.rot).toBe(180);
  });

  it('keeps a rack at its kind size and a mounted piece at its own', () => {
    const plan = syncMounts(
      emptyPlan([
        rackItem('r', 'rk_cab_42u_800x1000', 0, 0, 0, { w: 5, h: 9 }),
        gearItem('a', 'rg_server_1u', { rack: 'r', u: 1 }, { w: 1, d: 1, h: 1 }),
      ]),
    );
    expect(at(plan, 'r').w).toBe(0.8);
    expect(at(plan, 'a').w).toBe(0.4826);
    expect(at(plan, 'a').h).toBeCloseTo(0.04365, 4);
  });

  it('sets a piece free where it stood when its rack is gone', () => {
    const plan = syncMounts(
      emptyPlan([rackItem('r'), gearItem('a', 'rg_server_1u', { rack: 'r', u: 3 })]),
    );
    const gone = syncMounts({ ...plan, items: plan.items.filter((i) => i.id !== 'r') });
    expect(at(gone, 'a').mount).toBeUndefined();
    expect(at(gone, 'a').x).toBeCloseTo(at(plan, 'a').x, 6);
  });

  it('runs inside every commit, so a plain item patch drags the equipment along (one undo step)', () => {
    const plan = syncMounts(
      emptyPlan([rackItem('r'), gearItem('a', 'rg_server_1u', { rack: 'r', u: 3 })]),
    );
    const state = { plan, past: [], future: [], gesture: false };
    const next = commitPlan(state, {
      ...plan,
      items: plan.items.map((i) => (i.id === 'r' ? { ...i, x: 9 } : i)),
    });
    expect(next.past).toHaveLength(1);
    expect(at(next.plan!, 'a').x).toBeCloseTo(9, 3);
    expect(next.past?.[0]).toBe(plan);
  });

  it('costs nothing without racks', () => {
    const plan = emptyPlan([
      { id: 'x', kind: 'rg_server_1u', x: 1, y: 1, rot: 0, w: 1, d: 1, h: 1 },
    ]);
    expect(syncMounts(plan)).toBe(plan);
  });
});

describe('withRacks', () => {
  it('leaves a plan without rack fields alone', () => {
    const plan = emptyPlan([{ id: 'x', kind: 'sofa', x: 1, y: 1, rot: 0, w: 1, d: 1, h: 1 }]);
    expect(withRacks(plan)).toBe(plan);
  });

  it('drops a mount to a rack that is not there, one that clashes, one that is out of range and one on a kind that is not equipment', () => {
    const plan = withRacks(
      emptyPlan([
        rackItem('r'),
        gearItem('ok', 'rg_server_2u', { rack: 'r', u: 10 }),
        gearItem('clash', 'rg_server_1u', { rack: 'r', u: 11 }),
        gearItem('high', 'rg_server_2u', { rack: 'r', u: 42 }),
        gearItem('lost', 'rg_server_1u', { rack: 'nope', u: 1 }),
        gearItem('sofa', 'ap_extractor_fan', { rack: 'r', u: 1 }),
        gearItem('self', 'rg_server_1u', { rack: 'self', u: 1 }),
      ]),
    );
    expect(at(plan, 'ok').mount).toEqual({ rack: 'r', u: 10 });
    for (const id of ['clash', 'high', 'lost', 'sofa', 'self'])
      expect(at(plan, id).mount).toBeUndefined();
  });

  it('bounds and cleans the owner words, the extra entities and the door contacts', () => {
    expect(
      cleanGear({
        label: '  <b>NAS</b>\n one ',
        notes: 'a\nb\n\n\n\n\n\n\n\n\nc',
        serial: 'x'.repeat(99),
        asset: 5,
      }),
    ).toEqual({
      label: 'b NAS /b one',
      notes: 'a\nb',
      serial: 'x'.repeat(40),
    });
    expect(cleanGear({})).toBeUndefined();
    const many = Array.from({ length: 20 }, (_, i) => `sensor.n${i}`);
    expect(cleanEntities([...many, 'sensor.n1', 'Bad Id', 'light.x'], 'sensor.n0')).toHaveLength(
      12,
    );
    expect(cleanEntities(['sensor.n0'], 'sensor.n0')).toBeUndefined();
    expect(
      cleanRackMeta({ door: 'binary_sensor.rack_door', rearDoor: 'x', alertMin: 99999 }),
    ).toEqual({
      door: 'binary_sensor.rack_door',
      alertMin: 1440,
    });
    expect(cleanRackMeta({ alertMin: 0 })).toEqual({ alertMin: 1 });
  });

  it('removes rack fields from items that are no racks and mount fields from non-equipment', () => {
    const plan = withRacks(
      emptyPlan([
        {
          id: 's',
          kind: 'sofa',
          x: 1,
          y: 1,
          rot: 0,
          w: 1,
          d: 1,
          h: 1,
          rack: { door: 'binary_sensor.x' },
          entities: ['sensor.a', 'bad'],
        },
      ]),
    );
    expect(at(plan, 's').rack).toBeUndefined();
    expect(at(plan, 's').entities).toEqual(['sensor.a']);
  });

  it('is idempotent', () => {
    const once = withRacks(
      emptyPlan([
        rackItem('r', undefined, 2, 3, 0, { rack: { door: 'binary_sensor.d' } }),
        gearItem('a', 'rg_server_1u', { rack: 'r', u: 3 }, { entities: ['sensor.p'] }),
      ]),
    );
    expect(withRacks(once)).toBe(once);
    expect(at(once, 'r').rack?.door).toBe('binary_sensor.d');
  });
});
