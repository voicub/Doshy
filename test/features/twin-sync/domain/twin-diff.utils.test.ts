import { describe, expect, it } from 'vitest';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import type { Finding, FindingKind } from '@/features/twin-sync/domain/twin-finding.model';
import { ignoreIn, snoozeIn } from '@/features/twin-sync/domain/twin-prefs.utils';
import { ago, NOW, state } from '@test/features/twin-sync/twin-house.fixture';
import { item, makeFlat, reg, room, type Flat } from '@test/features/twin-sync/twin-small.fixture';

const run = (f: Flat, now = NOW) => diffPlan({ ...f, now });
const of = (findings: Finding[], kind: FindingKind) => findings.filter((x) => x.kind === kind);

describe('diffPlan on a flat that matches', () => {
  it('finds the things that are not on the plan yet and nothing broken', () => {
    const r = run(makeFlat());
    expect(r.findings.filter((f) => f.severity !== 'note' && f.kind !== 'room-no-area')).toEqual(
      [],
    );
    expect(
      of(r.findings, 'unplaced-entity')
        .map((f) => f.entity)
        .sort(),
    ).toEqual([
      'binary_sensor.kitchen_window',
      'light.bath_mirror',
      'sensor.bath_temperature',
      'sensor.kitchen_temperature',
    ]);
  });

  it('says nothing and gives no score while Home Assistant reports no states', () => {
    const f = makeFlat();
    const r = run({ ...f, states: {} });
    expect(r.findings).toEqual([]);
    expect(r.health.score).toBeNull();
  });
});

describe('bindings', () => {
  it('finds an entity that is gone and offers the renamed one first', () => {
    const f = makeFlat();
    delete f.states['light.kitchen_ceiling'];
    f.registry.entities = f.registry.entities.filter((e) => e.id !== 'light.kitchen_ceiling');
    f.states['light.kitchen_ceiling_2'] = state('light.kitchen_ceiling_2', 'on');
    f.registry.entities.push(reg('light.kitchen_ceiling_2', { areaId: 'kitchen' }));
    const [gone] = of(run(f).findings, 'missing-entity');
    expect(gone).toMatchObject({ severity: 'problem', itemId: 'lamp', roomId: 'kitchen' });
    expect(gone.fixes[0]).toMatchObject({
      action: { type: 'relink', entity: 'light.kitchen_ceiling_2' },
    });
    expect(gone.fixes.at(-1)?.action.type).toBe('unbind');
  });

  it('tells a disabled entity from a deleted one', () => {
    const f = makeFlat();
    delete f.states['light.bedroom_lamp'];
    f.registry.entities = f.registry.entities.map((e) =>
      e.id === 'light.bedroom_lamp' ? { ...e, disabled: true } : e,
    );
    expect(of(run(f).findings, 'disabled-entity')).toHaveLength(1);
    expect(of(run(f).findings, 'missing-entity')).toHaveLength(0);
  });

  it('reports an entity the registry knows but Home Assistant gives no state as no reading', () => {
    const f = makeFlat();
    delete f.states['light.bedroom_lamp'];
    expect(of(run(f).findings, 'unavailable')[0].title).toMatch(/gets no reading/);
  });

  it('waits fifteen minutes before an unavailable device counts, and hands a day-old one to maintenance', () => {
    const f = makeFlat();
    f.states['light.kitchen_ceiling'] = {
      ...state('light.kitchen_ceiling', 'unavailable'),
      last_changed: ago(5),
    };
    expect(of(run(f).findings, 'unavailable')).toHaveLength(0);
    f.states['light.kitchen_ceiling'] = {
      ...state('light.kitchen_ceiling', 'unavailable'),
      last_changed: ago(40),
    };
    expect(of(run(f).findings, 'unavailable')).toHaveLength(1);
    f.states['light.kitchen_ceiling'] = {
      ...state('light.kitchen_ceiling', 'unavailable'),
      last_changed: ago(60 * 30),
    };
    const r = run(f);
    expect(of(r.findings, 'unavailable')).toHaveLength(0);
    expect(of(r.findings, 'offline')[0]).toMatchObject({
      owner: 'maintenance',
      entity: 'light.kitchen_ceiling',
    });
  });

  it('flags a lamp linked to a sensor and a sensor linked to a lamp', () => {
    const f = makeFlat();
    f.plan.items.push(
      item({ id: 'bad1', kind: 'ceiling_light', entity: 'sensor.kitchen_temperature', x: 3, y: 3 }),
      item({ id: 'bad2', kind: 'sn_temp_aqara', entity: 'light.bath_mirror', x: 3.5, y: 3 }),
    );
    expect(
      of(run(f).findings, 'wrong-domain')
        .map((x) => x.itemId)
        .sort(),
    ).toEqual(['bad1', 'bad2']);
  });

  it('finds the same entity on two pieces and offers to unlink the one that does not belong', () => {
    const f = makeFlat();
    f.plan.items.push(
      item({ id: 'copy', kind: 'floor_lamp', entity: 'light.kitchen_ceiling', x: 8, y: 3 }),
    );
    const [dup] = of(run(f).findings, 'duplicate-binding');
    expect(dup.severity).toBe('note');
    expect(dup.fixes).toHaveLength(1);
    expect(dup.fixes[0].action).toMatchObject({ type: 'unbind', ref: { id: 'copy' } });
  });

  it('checks the links stored on rooms, openings and item parameters too', () => {
    const f = makeFlat();
    f.plan.rooms[0] = {
      ...f.plan.rooms[0],
      tempEntity: 'sensor.gone_temp',
      presenceEntities: ['binary_sensor.gone_pir'],
    };
    f.plan.openings[0] = { ...f.plan.openings[0], entity: 'binary_sensor.gone_window' };
    f.plan.items[0] = { ...f.plan.items[0], params: { plugEntity: 'switch.gone_plug' } };
    expect(
      of(run(f).findings, 'missing-entity')
        .map((x) => x.entity)
        .sort(),
    ).toEqual([
      'binary_sensor.gone_pir',
      'binary_sensor.gone_window',
      'sensor.gone_temp',
      'switch.gone_plug',
    ]);
  });
});

describe('coverage', () => {
  it('counts a device once however many entities it has, and skips a device that is already placed', () => {
    const f = makeFlat();
    f.registry.devices.push({ id: 'tag', name: 'Kitchen tag', areaId: 'kitchen', disabled: false });
    f.registry.entities = f.registry.entities.map((e) =>
      ['sensor.kitchen_temperature', 'binary_sensor.kitchen_window'].includes(e.id)
        ? { ...e, deviceId: 'tag', areaId: null }
        : e,
    );
    f.states['sensor.kitchen_humidity'] = state('sensor.kitchen_humidity', '40', {
      device_class: 'humidity',
    });
    f.registry.entities.push(reg('sensor.kitchen_humidity', { deviceId: 'tag' }));
    const unplaced = of(run(f).findings, 'unplaced-entity');
    expect(unplaced.filter((u) => u.id.includes('tag'))).toHaveLength(1);
    f.plan.items.push(
      item({ id: 'tagitem', kind: 'sn_temp_aqara', entity: 'sensor.kitchen_humidity', x: 1, y: 3 }),
    );
    expect(of(run(f).findings, 'unplaced-entity').filter((u) => u.id.includes('tag'))).toHaveLength(
      0,
    );
  });

  it('offers a one tap placement in the room of the entity area, and none when the area has no room', () => {
    const f = makeFlat();
    const r = run(f);
    const kitchen = of(r.findings, 'unplaced-entity').find(
      (u) => u.entity === 'sensor.kitchen_temperature',
    );
    expect(kitchen?.fixes[0]).toMatchObject({
      bulk: true,
      action: { type: 'place', placement: { roomId: 'kitchen' } },
    });
    const bath = of(r.findings, 'unplaced-entity').find((u) => u.entity === 'light.bath_mirror');
    expect(bath?.fixes).toEqual([]);
    expect(bath?.detail).toMatch(/no room/);
  });

  it('does not offer helpers, batteries or entities Home Assistant hides', () => {
    const f = makeFlat();
    f.states['sensor.kitchen_battery'] = state('sensor.kitchen_battery', '90', {
      device_class: 'battery',
    });
    f.states['light.hidden'] = state('light.hidden', 'off');
    f.registry.entities.push(reg('light.hidden', { hidden: true, areaId: 'kitchen' }));
    f.states['input_boolean.party'] = state('input_boolean.party', 'off');
    const ids = of(run(f).findings, 'unplaced-entity').map((u) => u.entity);
    expect(ids).not.toContain('light.hidden');
    expect(ids).not.toContain('sensor.kitchen_battery');
    expect(ids).not.toContain('input_boolean.party');
  });
});

describe('rooms and areas', () => {
  it('finds a room linked to nothing and offers the areas nobody uses', () => {
    const f = makeFlat();
    f.plan.rooms[2] = room({ id: 'study', name: 'Workshop', x: 0, y: 5, w: 3, h: 3 });
    const [shop] = of(run(f).findings, 'room-no-area');
    expect(shop).toMatchObject({ roomId: 'study' });
    expect(shop.fixes.map((x) => x.action)).toContainEqual({
      type: 'link-area',
      roomId: 'study',
      areaId: 'study_area',
    });
  });

  it('treats a room linked to a deleted area as unlinked', () => {
    const f = makeFlat();
    f.plan.rooms[1] = { ...f.plan.rooms[1], areas: ['removed_area'] };
    const found = of(run(f).findings, 'room-no-area').find((x) => x.roomId === 'bedroom');
    expect(found?.detail).toMatch(/gone/);
  });

  it('finds an area that has devices and no room, and ignores an empty one', () => {
    const f = makeFlat();
    const areas = of(run(f).findings, 'area-no-room');
    expect(areas.map((a) => a.areaId)).toEqual(['bathroom']);
    expect(areas[0].fixes[0].action).toEqual({ type: 'add-room', areaId: 'bathroom' });
  });

  it('finds a piece whose entity Home Assistant moved to another room', () => {
    const f = makeFlat();
    f.registry.entities = f.registry.entities.map((e) =>
      e.id === 'media_player.bedroom_tv' ? { ...e, areaId: 'kitchen' } : e,
    );
    const [moved] = of(run(f).findings, 'item-moved-area');
    expect(moved).toMatchObject({ itemId: 'tv', areaId: 'kitchen' });
    expect(moved.fixes[0].action).toEqual({ type: 'move-item', itemId: 'tv', roomId: 'kitchen' });
  });

  it('matches a room to an area by name when it has no explicit link', () => {
    const f = makeFlat();
    f.plan.rooms[2] = room({ id: 'study', name: 'Study', x: 0, y: 5 });
    expect(of(run(f).findings, 'room-no-area').map((x) => x.roomId)).not.toContain('kitchen');
    f.plan.rooms.push(room({ id: 'bath', name: 'Bathroom', x: 11, y: 0 }));
    expect(of(run(f).findings, 'room-no-area').map((x) => x.roomId)).not.toContain('bath');
  });
});

describe('sensors', () => {
  it('reports a temperature sensor that has been quiet for half a day but not a day', () => {
    const f = makeFlat();
    f.plan.items.push(
      item({
        id: 'tsens',
        kind: 'sn_temp_aqara',
        entity: 'sensor.kitchen_temperature',
        x: 1,
        y: 3,
      }),
    );
    f.states['sensor.kitchen_temperature'] = state(
      'sensor.kitchen_temperature',
      '21',
      { device_class: 'temperature' },
      60 * 13,
    );
    const [stale] = of(run(f).findings, 'stale-sensor');
    expect(stale.title).toMatch(/13 hours/);
    f.states['sensor.kitchen_temperature'] = state(
      'sensor.kitchen_temperature',
      '21',
      { device_class: 'temperature' },
      60 * 30,
    );
    const r = run(f);
    expect(of(r.findings, 'stale-sensor')).toHaveLength(0);
    expect(of(r.findings, 'offline')).toHaveLength(1);
  });

  it('reads low batteries from the maintenance board and honours its snooze', () => {
    const f = makeFlat();
    f.states['sensor.kitchen_battery'] = state('sensor.kitchen_battery', '8', {
      device_class: 'battery',
      unit_of_measurement: '%',
    });
    f.registry.entities.push(reg('sensor.kitchen_battery', { areaId: 'kitchen' }));
    const [low] = of(run(f).findings, 'low-battery');
    expect(low).toMatchObject({
      owner: 'maintenance',
      entity: 'sensor.kitchen_battery',
      roomId: 'kitchen',
    });
    f.plan.maintenance = { snoozed: { 'auto:battery:sensor.kitchen_battery': '2026-12-20' } };
    expect(of(run(f).findings, 'low-battery')).toHaveLength(0);
    f.plan.maintenance = { ignored: ['auto:battery:sensor.kitchen_battery'] };
    expect(of(run(f).findings, 'low-battery')).toHaveLength(0);
  });
});

describe('ignoring and snoozing', () => {
  it('moves an ignored finding to the quiet list and brings it back when the snooze ends', () => {
    const f = makeFlat();
    f.plan.rooms[2] = room({ id: 'study', name: 'Workshop', x: 0, y: 5, w: 3, h: 3 });
    const id = 'room-no-area:study';
    const ignored = run({ ...f, plan: ignoreIn(f.plan, [id], '2026-12-01', 'storage') });
    expect(ignored.findings.map((x) => x.id)).not.toContain(id);
    expect(ignored.quiet.map((x) => x.id)).toContain(id);
    const snoozed = snoozeIn(f.plan, [id], '2026-12-01', 7);
    expect(run({ ...f, plan: snoozed }).quiet.map((x) => x.id)).toContain(id);
    expect(run({ ...f, plan: snoozed }, NOW + 8 * 86_400_000).findings.map((x) => x.id)).toContain(
      id,
    );
  });
});

describe('the score', () => {
  it('is a share of what is right, weighted, and explained in words', () => {
    const f = makeFlat();
    f.plan.items.push(
      item({
        id: 'tsens',
        kind: 'sn_temp_aqara',
        entity: 'sensor.kitchen_temperature',
        x: 1,
        y: 3,
      }),
    );
    const r = run(f);
    expect(r.health.score).toBeGreaterThan(0);
    expect(r.health.score).toBeLessThan(100);
    expect(r.health.parts.map((p) => p.id)).toEqual(['bindings', 'coverage', 'rooms', 'sensors']);
    expect(r.health.parts.reduce((n, p) => n + p.weight, 0)).toBe(100);
    expect(r.health.parts.find((p) => p.id === 'coverage')?.text).toMatch(
      /4 of 7 devices are on the plan/,
    );
  });

  it('goes down when a link breaks and up when the owner ignores the finding', () => {
    const f = makeFlat();
    const base = run(f).health.score ?? 0;
    delete f.states['light.kitchen_ceiling'];
    f.registry.entities = f.registry.entities.filter((e) => e.id !== 'light.kitchen_ceiling');
    const broken = run(f);
    expect(broken.health.score ?? 100).toBeLessThan(base);
    const id = of(broken.findings, 'missing-entity')[0].id;
    const forgiven = run({ ...f, plan: ignoreIn(f.plan, [id], '2026-12-01') });
    expect(forgiven.health.score ?? 0).toBeGreaterThan(broken.health.score ?? 0);
  });

  it('lets a part with nothing to compare drop out instead of counting as perfect', () => {
    const f = makeFlat();
    f.registry.areas = [];
    f.registry.entities = [];
    const r = run(f);
    expect(r.health.parts.map((p) => p.id)).not.toContain('rooms');
    expect(r.health.parts.reduce((n, p) => n + p.weight, 0)).toBeLessThan(100);
  });
});
