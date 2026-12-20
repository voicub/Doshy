import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import type { Finding, FixAction } from '@/features/twin-sync/domain/twin-finding.model';
import { applyActions } from '@/features/twin-sync/domain/twin-fixes.utils';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { applySync, defaultChoice, planSync } from '@/features/twin-sync/domain/twin-sync.utils';
import { FAN, LIGHT, bathStates } from '@test/features/devices/domain/bathroom-switches.fixture';
import { NOW } from '@test/features/twin-sync/twin-house.fixture';
import { item, reg, room } from '@test/features/twin-sync/twin-small.fixture';

const registry: HaRegistry = {
  source: 'websocket',
  floors: [],
  areas: [{ id: 'bathroom', name: 'Bathroom', floorId: null }],
  devices: [{ id: 'dev_wall', name: 'Bathroom switch', areaId: 'bathroom', disabled: false }],
  entities: [
    reg(FAN, { deviceId: 'dev_wall', areaId: 'bathroom' }),
    reg(LIGHT, { deviceId: 'dev_wall', areaId: 'bathroom' }),
  ],
};
const bath = (over: Partial<Parameters<typeof room>[0]> = {}) =>
  room({ id: 'bath', name: 'Bathroom', x: 0, y: 0, w: 4, h: 3, areas: ['bathroom'], ...over });
const planOf = (rooms = [bath()], items: Plan['items'] = []): Plan => ({
  walls: [],
  openings: [],
  rooms,
  items,
});
const diff = (plan: Plan, states: Record<string, HAState> = bathStates()) =>
  diffPlan({ plan, states, registry, now: NOW });
const unset = (plan: Plan, states?: Record<string, HAState>) =>
  diff(plan, states).findings.find((f) => f.kind === 'room-fan-unset');
const apply = (plan: Plan, actions: FixAction[]) =>
  applyActions(plan, actions, { today: '2026-12-01', newId: () => 'new1' });

describe('room-fan-unset', () => {
  it('is found for the bathroom: the Fan switch, not the Light', () => {
    const f = unset(planOf()) as Finding;
    expect(f).toMatchObject({
      id: 'room-fan-unset:bath',
      severity: 'note',
      category: 'coverage',
      roomId: 'bath',
      entity: FAN,
      title: 'The Bathroom has a fan in Home Assistant that is not set on the room',
    });
    expect(f.detail).toBe(
      'Fan switches the extractor, but the room does not know it. Set it and the room shows the fan and can switch it.',
    );
    expect(f.fixes).toEqual([
      {
        id: 'set-fan',
        label: 'Set as the room fan',
        action: { type: 'set-room-fans', roomId: 'bath', entities: [FAN] },
      },
    ]);
    expect(f.fixes[0].bulk).toBeUndefined();
  });

  it('says fans when there are several', () => {
    const states = { ...bathStates(), 'fan.bath_extra': bathStates()[FAN] };
    const reg2 = {
      ...registry,
      entities: [...registry.entities, reg('fan.bath_extra', { areaId: 'bathroom' })],
    };
    const f = diffPlan({ plan: planOf(), states, registry: reg2, now: NOW }).findings.find(
      (x) => x.kind === 'room-fan-unset',
    ) as Finding;
    expect(f.title).toContain('has 2 fans');
    expect(f.title).toContain('are not set');
    expect(f.fixes[0].label).toBe('Set as the room fans');
  });

  it('stays quiet when fans are set, a fan piece is placed, or the room is an alcove or has no area', () => {
    expect(unset(planOf([bath({ fans: [FAN] })]))).toBeUndefined();
    expect(
      unset(
        planOf([bath()], [item({ id: 'p', kind: 'ap_extractor_fan', x: 1, y: 1, entity: FAN })]),
      ),
    ).toBeUndefined();
    expect(unset(planOf([bath({ areas: undefined, name: 'Hall' })]))).toBeUndefined();
    const alcove = room({
      id: 'al',
      name: 'Alcove',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      parent: 'x',
      areas: ['bathroom'],
    });
    expect(unset(planOf([alcove]))).toBeUndefined();
  });

  it('is fixed once, a second apply changes nothing, and the finding is gone', () => {
    const plan = planOf();
    const action = (unset(plan) as Finding).fixes[0].action;
    const once = apply(plan, [action]);
    expect(once.rooms[0].fans).toEqual([FAN]);
    expect(once.rooms[0].name).toBe('Bathroom');
    expect(apply(once, [action])).toEqual(once);
    expect(unset(once)).toBeUndefined();
  });

  it('merges into existing fans and skips a placement for the same entity', () => {
    const plan = planOf([bath({ fans: ['fan.a'] })]);
    const next = apply(plan, [
      { type: 'set-room-fans', roomId: 'bath', entities: [FAN, 'fan.a'] },
      {
        type: 'place',
        placement: {
          entity: FAN,
          pick: {
            entity: FAN,
            kind: 'ap_extractor_fan',
            role: 'item',
            priority: 1,
            label: 'fan',
          },
          roomId: 'bath',
        },
      },
    ]);
    expect(next.rooms[0].fans).toEqual(['fan.a', FAN]);
    expect(next.items).toHaveLength(0);
  });

  it('is silenced by ignore and snooze, and does not move the score', () => {
    const plan = planOf();
    const base = diff(plan);
    const quietOf = (a: FixAction) => diff(apply(plan, [a]));
    for (const a of [
      { type: 'ignore', ids: ['room-fan-unset:bath'] },
      { type: 'snooze', ids: ['room-fan-unset:bath'], days: 7 },
    ] as FixAction[]) {
      const r = quietOf(a);
      expect(r.findings.some((f) => f.kind === 'room-fan-unset')).toBe(false);
      expect(r.quiet.some((f) => f.kind === 'room-fan-unset')).toBe(true);
    }
    const ignored = diff(apply(plan, [{ type: 'ignore', ids: ['room-fan-unset:bath'] }]));
    expect(ignored.health.score).toBe(base.health.score);
  });
});

describe('a room fan is a binding', () => {
  it('missing entity becomes a missing-entity finding with relink and unbind fixes', () => {
    const plan = planOf([bath({ fans: ['switch.gone_fan'] })]);
    const f = diff(plan).findings.find(
      (x) => x.kind === 'missing-entity' && x.entity === 'switch.gone_fan',
    ) as Finding;
    expect(f).toBeDefined();
    const unbind = f.fixes.find((x) => x.action.type === 'unbind');
    expect(unbind).toBeDefined();
    expect(apply(plan, [unbind?.action as FixAction]).rooms[0].fans).toBeUndefined();
    const relink = f.fixes.find((x) => x.action.type === 'relink');
    if (relink) expect(apply(plan, [relink.action]).rooms[0].fans).not.toContain('switch.gone_fan');
  });

  it('an entity set as the room fan is no longer unplaced', () => {
    const unplaced = (p: Plan) =>
      diff(p)
        .findings.filter((f) => f.kind === 'unplaced-entity')
        .map((f) => f.entity);
    expect(unplaced(planOf())).toContain(FAN);
    expect(unplaced(planOf([bath({ fans: [FAN] })]))).not.toContain(FAN);
  });
});

describe('the sync wizard and room fans', () => {
  const input = { plan: planOf([]), states: bathStates(), registry, now: NOW };

  it('sets the fans of a room it creates, without an extra piece for it', () => {
    const sync = planSync(input);
    const { plan } = applySync(input, sync, defaultChoice(sync), () => `id${Math.random()}`);
    expect(plan.rooms).toHaveLength(1);
    expect(plan.rooms[0].fans).toEqual([FAN]);
    expect(plan.items.filter((i) => i.entity === FAN)).toHaveLength(1);
    expect(plan.items.some((i) => i.entity === LIGHT)).toBe(true);
  });

  it('leaves a room that already exists alone', () => {
    const own = { ...input, plan: planOf([bath()]) };
    const sync = planSync(own);
    const { plan } = applySync(own, sync, defaultChoice(sync));
    expect(plan.rooms[0].fans).toBeUndefined();
  });
});
