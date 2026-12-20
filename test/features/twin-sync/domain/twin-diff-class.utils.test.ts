import { describe, expect, it } from 'vitest';
import { roomSummary } from '@/features/plans/domain/rooms.utils';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import type { Finding, FixAction } from '@/features/twin-sync/domain/twin-finding.model';
import { applyActions } from '@/features/twin-sync/domain/twin-fixes.utils';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { NOW, state } from '@test/features/twin-sync/twin-house.fixture';
import { item, reg, room } from '@test/features/twin-sync/twin-small.fixture';

const FAN = 'switch.bathroom_switch_left';
const LIGHT = 'switch.bathroom_switch_right';

type Bathroom = { plan: Plan; states: Record<string, HAState>; registry: HaRegistry };

/** The owner's case: one wall switch device in the Bathroom with two switches, "Fan" and "Light". The plan draws only the Fan one, as a ceiling light. */
function bathroom(): Bathroom {
  const states = {
    [FAN]: state(FAN, 'on', { friendly_name: 'Fan' }),
    [LIGHT]: state(LIGHT, 'off', { friendly_name: 'Light' }),
  };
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
  const plan: Plan = {
    walls: [],
    openings: [],
    rooms: [room({ id: 'bath', name: 'Bathroom', x: 0, y: 0, w: 4, h: 3, areas: ['bathroom'] })],
    items: [
      item({
        id: 'fan',
        kind: 'ceiling_light',
        x: 2,
        y: 1.5,
        rot: 30,
        entity: FAN,
        params: { icon: 'pendant', size: 2 },
        color: '#ffffff',
      }),
    ],
  };
  return { plan, states, registry };
}

const diff = (f: Bathroom) => diffPlan({ ...f, now: NOW });
const find = (list: Finding[], kind: Finding['kind']) => list.find((x) => x.kind === kind);
const apply = (plan: Plan, actions: FixAction[]) =>
  applyActions(plan, actions, { today: '2026-12-01', newId: () => 'new1' });

describe('a fan drawn as a ceiling light', () => {
  it('is found, in plain words, with the redraw, the missing light and both', () => {
    const f = find(diff(bathroom()).findings, 'fan-on-light');
    expect(f).toBeDefined();
    expect(f).toMatchObject({
      severity: 'warning',
      entity: FAN,
      itemId: 'fan',
      roomName: 'Bathroom',
      title: "'Fan' is drawn as a ceiling light",
    });
    expect(f?.detail).toBe(
      'Named Fan, so it counts as a fan, not a light. On the plan it is a ceiling light, so it counts and glows as a light.',
    );
    expect(f?.fixes.map((x) => [x.id, x.label])).toEqual([
      ['draw-fan', 'Draw it as a fan'],
      ['place-light', 'Place Light as a light'],
      ['fix-both', 'Fix both'],
    ]);
  });

  it('is not found for a Light gang on a ceiling light, nor for a plain switch on a fixture', () => {
    const f = bathroom();
    f.plan.items[0] = { ...f.plan.items[0], entity: LIGHT };
    expect(find(diff(f).findings, 'fan-on-light')).toBeUndefined();
    f.states[LIGHT] = state(LIGHT, 'off', { friendly_name: 'Relay 2' });
    expect(find(diff(f).findings, 'fan-on-light')).toBeUndefined();
  });

  it('"Draw it as a fan" changes the kind in one step and keeps the entity, spot, turn and level', () => {
    const f = bathroom();
    f.plan.items[0] = { ...f.plan.items[0], level: 'L1' };
    const fix = find(diff(f).findings, 'fan-on-light')?.fixes[0];
    const next = apply(f.plan, [fix!.action]);
    expect(next.items).toHaveLength(1);
    expect(next.items[0]).toMatchObject({
      id: 'fan',
      kind: 'ap_extractor_fan',
      entity: FAN,
      x: 2,
      y: 1.5,
      rot: 30,
      level: 'L1',
      w: 0.25,
      d: 0.25,
    });
    expect(next.items[0].color).toBeUndefined();
    expect(next.items[0].params).toEqual({ size: 2 }); // the bulb icon goes, the rest stays
    expect(find(diffPlan({ ...f, plan: next, now: NOW }).findings, 'fan-on-light')).toBeUndefined();
  });

  it('"Fix both" draws the fan and places the light in the same room, once, with the room counting one light', () => {
    const f = bathroom();
    const both = find(diff(f).findings, 'fan-on-light')?.fixes.find((x) => x.id === 'fix-both');
    const actions = [both!.action, ...(both!.with ?? [])];
    const next = apply(f.plan, actions);
    expect(next.items.map((i) => [i.kind, i.entity])).toEqual([
      ['ap_extractor_fan', FAN],
      ['ceiling_light', LIGHT],
    ]);
    const placed = next.items[1];
    expect(placed.x).toBeGreaterThan(0);
    expect(placed.x).toBeLessThan(4);
    const states = { ...f.states };
    const sum = roomSummary(next, states, next.rooms[0]);
    expect(sum.lights).toEqual({ total: 1, on: 0, entities: [LIGHT] });
    // running the same fix again changes nothing
    expect(apply(next, actions).items).toHaveLength(2);
    const after = diffPlan({ ...f, plan: next, now: NOW }).findings;
    expect(after.filter((x) => x.entity === FAN || x.entity === LIGHT)).toEqual([]);
  });

  it('offers no "place the light" when the Light gang is already on the plan', () => {
    const f = bathroom();
    f.plan.items.push(item({ id: 'light', kind: 'ceiling_light', x: 3, y: 1, entity: LIGHT }));
    const fixes = find(diff(f).findings, 'fan-on-light')?.fixes ?? [];
    expect(fixes.map((x) => x.id)).toEqual(['draw-fan']);
  });

  it('finds the Light gang as a device of its own that is not on the plan, next to the fan', () => {
    const f = bathroom();
    const unplaced = diff(f).findings.filter((x) => x.kind === 'unplaced-entity');
    expect(unplaced.map((x) => x.entity)).toEqual([LIGHT]);
  });

  it('onboarding puts one fan and one light on an empty bathroom', () => {
    const f = bathroom();
    f.plan.items = [];
    const unplaced = diff(f).findings.filter((x) => x.kind === 'unplaced-entity');
    const kinds = unplaced.map((x) => {
      const a = x.fixes[0].action;
      return a.type === 'place' ? [a.placement.entity, a.placement.pick.kind] : [];
    });
    expect(kinds.sort()).toEqual([
      [FAN, 'ap_extractor_fan'],
      [LIGHT, 'ceiling_light'],
    ]);
    const actions = unplaced.map((x) => x.fixes[0].action);
    const next = apply(f.plan, actions);
    expect(next.items.map((i) => i.kind).sort()).toEqual(['ap_extractor_fan', 'ceiling_light']);
  });
});

describe('a light drawn as a fan', () => {
  it('is a note with "Draw it as a light", and a ceiling fan with a light kit is left alone', () => {
    const f = bathroom();
    f.states['light.vent_lamp'] = state('light.vent_lamp', 'off', { friendly_name: 'Vent lamp' });
    f.plan.items = [
      item({ id: 'a', kind: 'ap_extractor_fan', entity: 'light.vent_lamp' }),
      item({ id: 'b', kind: 'ap_ceiling_fan', x: 2, y: 2, entity: 'light.vent_lamp_2' }),
    ];
    f.states['light.vent_lamp_2'] = state('light.vent_lamp_2', 'off');
    const found = diff(f).findings.filter((x) => x.kind === 'light-on-fan');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: 'note', itemId: 'a' });
    expect(found[0].fixes.map((x) => x.label)).toEqual(['Draw it as a light']);
    const next = apply(f.plan, [found[0].fixes[0].action]);
    expect(next.items[0].kind).toBe('ceiling_light');
    expect(next.items[0].entity).toBe('light.vent_lamp');
  });
});
