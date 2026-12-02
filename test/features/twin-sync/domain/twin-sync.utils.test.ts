import { describe, expect, it } from 'vitest';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import {
  NEW_LEVEL,
  SKIP,
  applySync,
  defaultChoice,
  floorsByLevel,
  planSync,
} from '@/features/twin-sync/domain/twin-sync.utils';
import { blankPlan, makeHouse, NOW, state } from '@test/features/twin-sync/twin-house.fixture';
import { item, room } from '@test/features/twin-sync/twin-small.fixture';

const house = makeHouse();
const input = (plan = blankPlan()) => ({
  plan,
  states: house.states,
  registry: house.registry,
  now: NOW,
});
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w - 0.001 &&
  a.x + a.w > b.x + 0.001 &&
  a.y < b.y + b.h - 0.001 &&
  a.y + a.h > b.y + 0.001;

describe('the house fixture is the size the owner has', () => {
  it('has three floors, 25 areas and about 300 entities', () => {
    expect(house.registry.floors).toHaveLength(3);
    expect(house.registry.areas).toHaveLength(25);
    expect(Object.keys(house.states).length).toBeGreaterThanOrEqual(290);
  });
});

describe('planSync on an empty plan', () => {
  const sync = planSync(input());

  it('suggests a level per floor, reusing the plan level whose name matches', () => {
    expect(sync.floors.map((f) => [f.floorId, f.why])).toEqual([
      ['basement', 'new'],
      ['ground_floor', 'name'],
      ['first_floor', 'new'],
    ]);
    expect(sync.floors[1].suggest).toBe('L0');
    expect(sync.floors[0].suggest).toBe(NEW_LEVEL);
  });

  it('wants a room for every area and one marker per device, not per entity', () => {
    expect(sync.rooms).toHaveLength(25);
    expect(sync.placements.length).toBeGreaterThan(100);
    expect(sync.placements.length).toBeLessThan(Object.keys(house.states).length / 2);
    expect(new Set(sync.placements.map((p) => p.key)).size).toBe(sync.placements.length);
  });

  it('changes nothing: a preview is only a preview', () => {
    const plan = blankPlan();
    planSync(input(plan));
    expect(plan).toEqual(blankPlan());
  });
});

describe('applySync from nothing', () => {
  const sync = planSync(input());
  const result = applySync(input(), sync, { ...defaultChoice(sync), doors: true });
  const { plan } = result;

  it('builds the levels from the floors, linked to them and stacked bottom to top', () => {
    expect(result.levels).toBe(2);
    const levels = levelsOf(plan);
    expect(levels.map((l) => l.floor).sort()).toEqual(['basement', 'first_floor', 'ground_floor']);
    const byFloor = Object.fromEntries(levels.map((l) => [l.floor, l.elevation]));
    expect(byFloor.basement).toBeLessThan(byFloor.ground_floor ?? 0);
    expect(byFloor.first_floor).toBeGreaterThan(byFloor.ground_floor ?? 0);
  });

  it('makes a room per area on the level of its floor, walled, linked to the area and not overlapping', () => {
    expect(plan.rooms).toHaveLength(25);
    const levels = levelsOf(plan);
    const floorOf = (areaId: string) => house.registry.areas.find((a) => a.id === areaId)?.floorId;
    for (const r of plan.rooms) {
      const floor = floorOf(r.areas?.[0] ?? '');
      if (!floor) continue;
      const lvl = levels.find((l) => l.floor === floor);
      expect(r.level ?? levels[0].id).toBe(lvl?.id);
    }
    const byLevel = new Map<string, typeof plan.rooms>();
    for (const r of plan.rooms)
      byLevel.set(r.level ?? levels[0].id, [...(byLevel.get(r.level ?? levels[0].id) ?? []), r]);
    for (const rooms of byLevel.values())
      for (let i = 0; i < rooms.length; i++)
        for (let j = i + 1; j < rooms.length; j++) expect(overlap(rooms[i], rooms[j])).toBe(false);
    expect(plan.walls.length).toBeGreaterThan(plan.rooms.length * 2);
  });

  it('joins neighbouring rooms with doors that sit on real walls', () => {
    expect(plan.openings.length).toBeGreaterThan(15);
    const walls = new Set(plan.walls.map((w) => w.id));
    for (const o of plan.openings) {
      expect(walls.has(o.wallId)).toBe(true);
      expect(o.t).toBeGreaterThan(0);
      expect(o.t).toBeLessThan(1);
    }
  });

  it('places every device in the room of its area, inside it, bound to its entity', () => {
    const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
    const areaRoom = new Map(plan.rooms.map((r) => [r.areas?.[0], r]));
    for (const p of sync.placements) {
      const bound = plan.items.find((i) => i.entity === p.entity) ?? undefined;
      if (!bound) continue; // a temperature sensor on the room chip, a contact on an opening
      const r = areaRoom.get(p.areaId);
      expect(bound.x).toBeGreaterThanOrEqual((r?.x ?? 0) - 0.01);
      expect(bound.x).toBeLessThanOrEqual((r?.x ?? 0) + (r?.w ?? 0) + 0.01);
      expect(bound.y).toBeGreaterThanOrEqual((r?.y ?? 0) - 0.01);
      expect(bound.y).toBeLessThanOrEqual((r?.y ?? 0) + (r?.h ?? 0) + 0.01);
    }
    expect(rooms.size).toBe(25);
    expect(plan.rooms.filter((r) => r.tempEntity).length).toBeGreaterThan(15);
  });

  it('leaves a plan that matches Home Assistant: a perfect score and nothing to fix', () => {
    const r = diffPlan({ ...input(plan) });
    expect(r.health.score).toBe(100);
    expect(r.findings).toEqual([]);
    expect(plan.twin?.syncedAt).toBe(new Date(NOW).toISOString());
  });

  it('is repeatable: the second sync finds nothing new', () => {
    const again = planSync(input(plan));
    expect(again.rooms).toEqual([]);
    expect(again.placements).toEqual([]);
    expect(again.pins).toEqual([]);
    expect(again.floors.every((f) => f.why === 'linked')).toBe(true);
  });
});

describe('applySync on a plan the owner has built', () => {
  const mine = () => ({
    ...blankPlan(),
    rooms: [
      room({ id: 'k', name: 'My kitchen', x: 0, y: 0, w: 5, h: 4 }),
      room({ id: 'l', name: 'Lounge', x: 6, y: 0, w: 5, h: 4, areas: ['living_room'] }),
    ],
    items: [
      item({
        id: 'lamp',
        kind: 'floor_lamp',
        x: 1.234,
        y: 2.5,
        rot: 33,
        entity: 'light.kitchen_ceiling',
      }),
    ],
  });

  it('matches a room to an area by name and saves the match, adding only what is missing', () => {
    const sync = planSync(input(mine()));
    expect(sync.pins.map((p) => [p.roomId, p.areaIds])).toEqual([['k', ['kitchen']]]);
    expect(sync.rooms.map((r) => r.areaId)).not.toContain('kitchen');
    expect(sync.rooms.map((r) => r.areaId)).not.toContain('living_room');
    const { plan } = applySync(input(mine()), sync, defaultChoice(sync));
    expect(plan.rooms.find((r) => r.id === 'k')?.areas).toEqual(['kitchen']);
    expect(plan.rooms.find((r) => r.id === 'k')?.name).toBe('My kitchen');
  });

  it('never moves, renames or rebinds what is already there, and does not double a device it already shows', () => {
    const before = mine();
    const sync = planSync(input(before));
    const { plan } = applySync(input(before), sync, defaultChoice(sync));
    expect(plan.items.find((i) => i.id === 'lamp')).toEqual(before.items[0]);
    expect(plan.items.filter((i) => i.entity === 'light.kitchen_ceiling')).toHaveLength(1);
    // the only thing a sync adds to a room that exists is an empty chip sensor (the temperature of its area)
    expect(plan.rooms.find((r) => r.id === 'l')).toMatchObject(before.rooms[1]);
    expect(plan.rooms.find((r) => r.id === 'l')?.tempEntity).toBe('sensor.living_room_temperature');
  });

  it('puts the new rooms beside the existing ones, never on top', () => {
    const sync = planSync(input(mine()));
    const { plan } = applySync(input(mine()), sync, defaultChoice(sync));
    const added = plan.rooms.filter((r) => !['k', 'l'].includes(r.id) && !r.level);
    expect(added.length).toBeGreaterThan(5);
    for (const r of added) expect(r.x).toBeGreaterThanOrEqual(11);
  });

  it('puts a floor on a level the owner picks, or leaves it out', () => {
    const base = { ...mine(), levels: [{ id: 'main', name: 'Main', elevation: 0, height: 2.78 }] };
    const sync = planSync(input(base));
    expect(sync.floors.find((f) => f.floorId === 'ground_floor')?.suggest).toBe(NEW_LEVEL);
    const choice = {
      ...defaultChoice(sync),
      floorLevel: { basement: SKIP, ground_floor: 'main', first_floor: SKIP },
    };
    const { plan } = applySync(input(base), sync, choice);
    expect(levelsOf(plan)).toHaveLength(1);
    expect(levelsOf(plan)[0].floor).toBe('ground_floor');
  });

  it('remembers what the owner skipped and does not offer it again', () => {
    const sync = planSync(input());
    const skipDevice = sync.placements[0];
    const skipArea = sync.rooms[0];
    const { plan } = applySync(input(), sync, {
      ...defaultChoice(sync),
      skipDevices: [skipDevice.key],
      skipAreas: [skipArea.areaId],
    });
    expect(plan.rooms.some((r) => r.areas?.includes(skipArea.areaId))).toBe(false);
    expect(plan.items.some((i) => i.entity === skipDevice.entity)).toBe(false);
    expect(plan.twin?.ignored?.[`unplaced-entity:${skipDevice.key}`]?.reason).toBe(
      'Skipped when syncing',
    );
    expect(plan.twin?.ignored?.[`area-no-room:${skipArea.areaId}`]).toBeDefined();
    const report = diffPlan({ ...input(plan) });
    expect(report.findings.map((f) => f.id)).not.toContain(`area-no-room:${skipArea.areaId}`);
  });

  it('lists what Home Assistant lost or moved for a decision, and deletes nothing', () => {
    const base = {
      ...mine(),
      items: [
        ...mine().items,
        item({ id: 'old', kind: 'ceiling_light', x: 3, y: 3, entity: 'light.deleted_long_ago' }),
      ],
    };
    const sync = planSync(input(base));
    expect(sync.attention.map((f) => f.kind)).toContain('missing-entity');
    const { plan } = applySync(input(base), sync, defaultChoice(sync));
    expect(plan.items.find((i) => i.id === 'old')?.entity).toBe('light.deleted_long_ago');
  });

  it('adds nothing when everything is skipped', () => {
    const sync = planSync(input());
    const choice = {
      ...defaultChoice(sync),
      floorLevel: Object.fromEntries(sync.floors.map((f) => [f.floorId, SKIP])),
      skipAreas: sync.rooms.map((r) => r.areaId),
      skipDevices: sync.placements.map((p) => p.key),
    };
    const result = applySync(input(), sync, choice);
    expect(result).toMatchObject({ levels: 0, rooms: 0, placed: 0 });
    expect(result.plan.items).toEqual([]);
  });
});

describe('a Home Assistant token that cannot read the registries', () => {
  it('still syncs floors, rooms and devices by area', () => {
    const entityArea = new Map(
      house.registry.entities.map((e) => [
        e.id,
        e.areaId ?? house.registry.devices.find((d) => d.id === e.deviceId)?.areaId ?? null,
      ]),
    );
    const registry = {
      source: 'template' as const,
      floors: house.registry.floors,
      areas: house.registry.areas,
      devices: [],
      entities: house.registry.entities.map((e) => ({
        ...e,
        deviceId: null,
        areaId: entityArea.get(e.id) ?? null,
        category: null,
      })),
    };
    const states = {
      ...house.states,
      'sensor.kitchen_battery': state('sensor.kitchen_battery', '50', { device_class: 'battery' }),
    };
    const sync = planSync({ plan: blankPlan(), states, registry, now: NOW });
    expect(sync.rooms).toHaveLength(25);
    expect(sync.placements.length).toBeGreaterThan(100);
  });
});

describe('floor order', () => {
  const floor = (id: string, level: number | null) => ({ id, name: id, level });
  const reg = (levels: [string, number | null][]) => ({
    ...house.registry,
    floors: levels.map(([id, l]) => floor(id, l)),
  });

  it('goes by level number bottom to top when Home Assistant gave them', () => {
    expect(
      floorsByLevel(
        reg([
          ['up', 1],
          ['down', -1],
          ['mid', 0],
        ]),
      ).map((f) => f.id),
    ).toEqual(['down', 'mid', 'up']);
  });

  it('keeps the order Home Assistant lists them when a level is unknown', () => {
    expect(
      floorsByLevel(
        reg([
          ['up', 1],
          ['tower', null],
          ['down', -1],
        ]),
      ).map((f) => f.id),
    ).toEqual(['up', 'tower', 'down']);
  });

  it('puts a basement below the level it is added to and an upper floor above, even when the basement is listed first', () => {
    const registry = reg([
      ['basement', -1],
      ['ground_floor', 0],
      ['first_floor', 1],
    ]);
    const states = house.states;
    const base = {
      ...blankPlan(),
      levels: [{ id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 }],
    };
    const sync = planSync({ plan: base, states, registry, now: NOW });
    const { plan } = applySync(
      { plan: base, states, registry, now: NOW },
      sync,
      defaultChoice(sync),
    );
    const at = Object.fromEntries(levelsOf(plan).map((l) => [l.floor, l.elevation]));
    expect(at.basement).toBeLessThan(at.ground_floor ?? 0);
    expect(at.first_floor).toBeGreaterThan(at.ground_floor ?? 0);
  });
});
