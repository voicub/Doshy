import { describe, expect, it } from 'vitest';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import { fixContextOf } from '@/features/twin-sync/domain/twin-fix-context.utils';
import { applyActions, rebind } from '@/features/twin-sync/domain/twin-fixes.utils';
import type { FixAction } from '@/features/twin-sync/domain/twin-finding.model';
import { pickFor } from '@/features/twin-sync/domain/twin-kinds.utils';
import { NOW, state } from '@test/features/twin-sync/twin-house.fixture';
import { item, makeFlat } from '@test/features/twin-sync/twin-small.fixture';

const ctx = {
  today: '2026-12-01',
  newId: (() => {
    let n = 0;
    return () => `n${++n}`;
  })(),
};

describe('rebind', () => {
  it('replaces and removes a link wherever it is stored', () => {
    const { plan } = makeFlat();
    const base = {
      ...plan,
      rooms: plan.rooms.map((r) =>
        r.id === 'kitchen'
          ? { ...r, tempEntity: 'sensor.a', presenceEntities: ['b.one', 'b.two'] }
          : r,
      ),
      openings: plan.openings.map((o) => ({ ...o, entity: 'binary_sensor.w' })),
      items: plan.items.map((i) =>
        i.id === 'lamp' ? { ...i, params: { plugEntity: 'switch.p', size: 2 } } : i,
      ),
    };
    const swapped = rebind(
      base,
      { site: 'room', id: 'kitchen', field: 'tempEntity' },
      'sensor.new',
    );
    expect(swapped.rooms[0].tempEntity).toBe('sensor.new');
    const dropped = rebind(base, { site: 'room', id: 'kitchen', field: 'tempEntity' }, undefined);
    expect('tempEntity' in dropped.rooms[0]).toBe(false);
    const list = rebind(
      base,
      { site: 'room', id: 'kitchen', field: 'presenceEntities', entity: 'b.one' },
      'b.three',
    );
    expect(list.rooms[0].presenceEntities).toEqual(['b.three', 'b.two']);
    const emptied = rebind(
      rebind(
        base,
        { site: 'room', id: 'kitchen', field: 'presenceEntities', entity: 'b.one' },
        undefined,
      ),
      { site: 'room', id: 'kitchen', field: 'presenceEntities', entity: 'b.two' },
      undefined,
    );
    expect('presenceEntities' in emptied.rooms[0]).toBe(false);
    expect(
      rebind(base, { site: 'opening', id: 'o1', field: 'entity' }, undefined).openings[0].entity,
    ).toBeUndefined();
    const param = rebind(
      base,
      { site: 'item', id: 'lamp', field: 'param', key: 'plugEntity' },
      undefined,
    );
    expect(param.items[0].params).toEqual({ size: 2 });
    expect(
      rebind(base, { site: 'item', id: 'lamp', field: 'entity' }, undefined).items[0].entity,
    ).toBeUndefined();
  });

  it('leaves every other piece untouched', () => {
    const { plan } = makeFlat();
    const next = rebind(plan, { site: 'item', id: 'lamp', field: 'entity' }, 'light.other');
    expect(next.items[1]).toBe(plan.items[1]);
  });
});

describe('applyActions', () => {
  it('relinks a broken link and undoes nothing else', () => {
    const f = makeFlat();
    const next = applyActions(
      f.plan,
      [{ type: 'relink', ref: { site: 'item', id: 'lamp', field: 'entity' }, entity: 'light.new' }],
      ctx,
    );
    expect(next.items.find((i) => i.id === 'lamp')?.entity).toBe('light.new');
    expect(next.items.filter((i) => i.entity !== 'light.new')).toHaveLength(2);
  });

  it('links a room to an area once', () => {
    const f = makeFlat();
    const a: FixAction = { type: 'link-area', roomId: 'study', areaId: 'study_area' };
    const once = applyActions(f.plan, [a, a], ctx);
    expect(once.rooms.find((r) => r.id === 'study')?.areas).toEqual(['study_area']);
  });

  it('places a device in its room, bound to the entity, inside the room and clear of what is there', () => {
    const f = makeFlat();
    const pick = pickFor(f.states['light.bath_mirror']);
    if (!pick) throw new Error('no pick');
    const next = applyActions(
      f.plan,
      [{ type: 'place', placement: { entity: 'light.bath_mirror', pick, roomId: 'kitchen' } }],
      ctx,
    );
    const added = next.items.at(-1);
    expect(added).toMatchObject({ kind: 'ceiling_light', entity: 'light.bath_mirror' });
    expect(added?.x).toBeGreaterThan(0);
    expect(added?.x).toBeLessThan(5);
    expect(Math.hypot((added?.x ?? 0) - 2.5, (added?.y ?? 0) - 2)).toBeGreaterThan(0.3); // not on top of the lamp already hanging in the middle
  });

  it('binds a window contact to a free window of the room instead of adding a piece', () => {
    const f = makeFlat();
    const pick = pickFor(f.states['binary_sensor.kitchen_window']);
    if (!pick) throw new Error('no pick');
    const next = applyActions(
      f.plan,
      [
        {
          type: 'place',
          placement: { entity: 'binary_sensor.kitchen_window', pick, roomId: 'kitchen' },
        },
      ],
      ctx,
    );
    expect(next.openings[0].entity).toBe('binary_sensor.kitchen_window');
    expect(next.items).toHaveLength(f.plan.items.length);
  });

  it('puts a temperature sensor on the room chip when the room has none, and on a piece when it has', () => {
    const f = makeFlat();
    const pick = pickFor(f.states['sensor.kitchen_temperature']);
    if (!pick) throw new Error('no pick');
    const place = (entity: string): FixAction => ({
      type: 'place',
      placement: { entity, pick, roomId: 'kitchen' },
    });
    const first = applyActions(f.plan, [place('sensor.kitchen_temperature')], ctx);
    expect(first.rooms[0].tempEntity).toBe('sensor.kitchen_temperature');
    const second = applyActions(first, [place('sensor.other_temperature')], ctx);
    expect(second.rooms[0].tempEntity).toBe('sensor.kitchen_temperature');
    expect(second.items.at(-1)).toMatchObject({
      kind: 'sn_temp_aqara',
      entity: 'sensor.other_temperature',
    });
  });

  it('is safe to run twice: a device already on the plan is not added again', () => {
    const f = makeFlat();
    const pick = pickFor(f.states['light.bath_mirror']);
    if (!pick) throw new Error('no pick');
    const a: FixAction = {
      type: 'place',
      placement: { entity: 'light.bath_mirror', pick, roomId: 'kitchen' },
    };
    const once = applyActions(f.plan, [a, a], ctx);
    expect(once.items.filter((i) => i.entity === 'light.bath_mirror')).toHaveLength(1);
    expect(applyActions(once, [a], ctx).items).toHaveLength(once.items.length);
  });

  it('fixes everything the diff offers in one pass and the diff is then clean of it', () => {
    const f = makeFlat();
    const input = { ...f, now: NOW };
    const before = diffPlan(input);
    const bulk = before.findings.flatMap((x) =>
      x.fixes
        .filter((fx) => fx.bulk)
        .slice(0, 1)
        .map((fx) => fx.action),
    );
    expect(bulk.length).toBeGreaterThan(1);
    const plan = applyActions(f.plan, bulk, fixContextOf(input));
    const after = diffPlan({ ...input, plan });
    expect(after.findings.filter((x) => x.kind === 'unplaced-entity' && x.fixes.length)).toEqual(
      [],
    );
    expect(after.health.score ?? 0).toBeGreaterThan(before.health.score ?? 100);
  });

  it('moves a piece to the room Home Assistant now says, onto that room level', () => {
    const f = makeFlat();
    const plan = {
      ...f.plan,
      rooms: f.plan.rooms.map((r) => (r.id === 'kitchen' ? { ...r, level: 'L1' } : r)),
    };
    const next = applyActions(plan, [{ type: 'move-item', itemId: 'tv', roomId: 'kitchen' }], ctx);
    const tv = next.items.find((i) => i.id === 'tv');
    expect(tv?.level).toBe('L1');
    expect(tv?.x).toBeLessThan(5);
  });

  it('adds a room for an area with its walls and the link, beside the rooms there', () => {
    const f = makeFlat();
    const next = applyActions(
      f.plan,
      [{ type: 'add-room', areaId: 'bathroom' }],
      fixContextOf({ ...f, now: NOW }),
    );
    const bath = next.rooms.find((r) => r.areas?.includes('bathroom'));
    expect(bath?.name).toBe('Bathroom');
    expect(bath?.x).toBeGreaterThan(10);
    expect(next.walls.length).toBeGreaterThan(f.plan.walls.length);
  });

  it('records ignores and snoozes in the plan', () => {
    const f = makeFlat();
    const next = applyActions(
      f.plan,
      [
        { type: 'ignore', ids: ['room-no-area:study'], reason: 'storage <b>' },
        { type: 'snooze', ids: ['unplaced-entity:light.bath_mirror'], days: 3 },
      ],
      ctx,
    );
    expect(next.twin?.ignored?.['room-no-area:study']).toEqual({
      at: '2026-12-01',
      reason: 'storage b',
    });
    expect(next.twin?.snoozed?.['unplaced-entity:light.bath_mirror']).toBe('2026-12-04');
  });

  it('does not touch what the owner placed', () => {
    const f = makeFlat();
    const mine = item({
      id: 'mine',
      kind: 'floor_lamp',
      x: 1.1,
      y: 1.1,
      rot: 37,
      entity: 'light.hand_placed',
    });
    const plan = { ...f.plan, items: [...f.plan.items, mine] };
    const state2 = { ...f.states, 'light.hand_placed': state('light.hand_placed', 'on') };
    const input = { plan, states: state2, registry: f.registry, now: NOW };
    const all = diffPlan(input).findings.flatMap((x) =>
      x.fixes.filter((fx) => fx.bulk).map((fx) => fx.action),
    );
    const next = applyActions(plan, all, fixContextOf(input));
    expect(next.items.find((i) => i.id === 'mine')).toBe(mine);
  });
});
