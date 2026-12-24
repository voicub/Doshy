import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  addLevelTo,
  buildingExtent,
  overlappingLevels,
  removeLevelFrom,
  setBuildingTypeIn,
  setRoofIn,
  updateLevelIn,
  withDefaultLevels,
  entryOf,
  setEntryIn,
  MIN_LEVEL_HEIGHT,
  MAX_LEVEL_HEIGHT,
} from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { room, ids, twoStoreys } from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';

test('plans without levels get an apartment on a raised ground floor, complete plans are untouched', () => {
  const legacy: Plan = { rooms: [], walls: [], openings: [], items: [] };
  const p = withDefaultLevels(legacy);
  assert.deepEqual(p.building, { type: 'apartment' });
  assert.equal(p.levels!.length, 1);
  assert.equal(p.levels![0].elevation, 1, 'a raised ground floor');
  assert.equal(withDefaultLevels(p), p);
});

test('duplicating a level remaps wall ids, openings and alcoves and sits on top by default', () => {
  const plan = twoStoreys();
  plan.rooms.push(room('alc', 3, 0, 1, 1, { level: 'L0', parent: 'A0', tempEntity: 'sensor.t' }));
  plan.items[0].entity = 'light.x';
  let n = 0;
  const { plan: out, id } = addLevelTo(plan, { copyFrom: 'L0' }, () => `n${++n}`);
  assert.equal(id, 'L2');
  const level = out.levels!.find((l) => l.id === id)!;
  assert.equal(level.elevation, 5.56);
  const walls = out.walls.filter((w) => w.level === id);
  assert.equal(walls.length, 2);
  assert.ok(walls.every((w) => !plan.walls.some((o) => o.id === w.id)));
  const op = out.openings.find((o) => o.level === id)!;
  assert.ok(walls.some((w) => w.id === op.wallId));
  assert.equal(op.width, 1);
  const alcove = out.rooms.find((r) => r.level === id && r.name === 'alc')!;
  assert.equal(alcove.parent, out.rooms.find((r) => r.level === id && r.name === 'A0')!.id);
  assert.equal(alcove.tempEntity, undefined);
  assert.equal(out.items.find((i) => i.level === id)?.entity, undefined);
  assert.equal(out.walls.length, plan.walls.length + 2);
  assert.equal(out.items.length, plan.items.length + 1);
  assert.deepEqual(
    out.walls.filter((w) => w.level === 'L0'),
    plan.walls.filter((w) => w.level === 'L0'),
  );
  const bare = addLevelTo(plan, { name: 'Cellar', elevation: -2.78, height: 9 });
  assert.deepEqual(bare.plan.levels!.at(-1), {
    id: 'L2',
    name: 'Cellar',
    elevation: -2.78,
    height: 4.5,
  });
});

test('removing a level takes its entities and never the last level', () => {
  const plan = twoStoreys();
  const out = removeLevelFrom(plan, 'L1');
  assert.deepEqual(
    out.levels!.map((l) => l.id),
    ['L0'],
  );
  assert.ok(
    [...out.walls, ...out.rooms, ...out.items, ...out.openings].every((e) => e.level === 'L0'),
  );
  assert.equal(out.openings.length, 1);
  assert.equal(removeLevelFrom(out, 'L0'), out);
  assert.equal(removeLevelFrom(plan, 'nope'), plan);
});

test('level edits are sanitised and building type switches', () => {
  const plan = twoStoreys();
  const out = updateLevelIn(plan, 'L1', { name: '  ', elevation: NaN, height: 9 });
  assert.deepEqual(
    out.levels!.find((l) => l.id === 'L1'),
    { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 4.5 },
  );
  assert.equal(updateLevelIn(plan, 'x', { name: 'q' }), plan);
  assert.equal(setBuildingTypeIn(plan, 'house').building!.type, 'house');
});

test('setting the roof keeps the building, and an unchanged roof returns the same plan', () => {
  const house = setBuildingTypeIn(twoStoreys(), 'house');
  const hip = { type: 'hip', pitch: 40, overhang: 0.2 } as const;
  const out = setRoofIn(house, hip);
  assert.deepEqual(out.building, { ...house.building, roof: hip });
  assert.equal(setRoofIn(out, { ...hip }), out);
  assert.deepEqual(house.building!.roof, undefined);
});

test('overlapping floors and total building height', () => {
  const lv = (id: string, elevation: number, height: number) => ({
    id,
    name: id,
    elevation,
    height,
  });
  assert.equal(overlappingLevels([lv('a', 0, 2.78), lv('b', 2.78, 2.78)]).length, 0);
  assert.deepEqual(
    overlappingLevels([lv('a', 0, 2.78), lv('b', 2, 2.78)]).map(([l, u]) => [l.id, u.id]),
    [['a', 'b']],
  );
  const e = buildingExtent([lv('c', -2.78, 2.78), lv('a', 0, 2.78), lv('b', 2.78, 2.78)]);
  assert.ok(Math.abs(e.height - 8.34) < 1e-9 && e.bottom === -2.78);
  assert.equal(buildingExtent([lv('p', 1, 2.78)]).height, 3.78);
});

test('level heights are kept between the exported limits', () => {
  assert.equal(MIN_LEVEL_HEIGHT, 2.2);
  assert.equal(MAX_LEVEL_HEIGHT, 4.5);
  const plan = twoStoreys();
  const low = updateLevelIn(plan, 'L1', { height: 1 });
  assert.equal(low.levels!.find((l) => l.id === 'L1')!.height, MIN_LEVEL_HEIGHT);
  const keep = updateLevelIn(plan, 'L1', { height: Infinity, elevation: 3.00049 });
  assert.deepEqual(
    keep.levels!.find((l) => l.id === 'L1'),
    { id: 'L1', name: 'Upstairs', elevation: 3, height: 2.78 },
  );
});

test('entryOf reads the saved choice, maps the old street to stairs and defaults by building type', () => {
  assert.equal(entryOf(undefined), 'hallway');
  assert.equal(entryOf({ type: 'apartment' }), 'hallway');
  assert.equal(entryOf({ type: 'house' }), 'stairs');
  assert.equal(entryOf({ type: 'house', entry: 'street' }), 'stairs');
  assert.equal(entryOf({ type: 'apartment', entry: 'door' }), 'door');
});

test('setEntryIn returns the same plan when the entry already is that, and keeps the rest of the building', () => {
  const plan = setBuildingTypeIn(twoStoreys(), 'house');
  assert.equal(setEntryIn(plan, 'stairs'), plan);
  const before = structuredClone(plan);
  const out = setEntryIn(plan, 'door');
  assert.deepEqual(out.building, { ...plan.building, entry: 'door' });
  assert.deepEqual(plan, before);
});

test('setBuildingTypeIn keeps the building object when the type is unchanged', () => {
  const plan = twoStoreys();
  const same = setBuildingTypeIn(plan, plan.building!.type);
  assert.equal(same.building, plan.building);
});

test('level operations never mutate the input plan', () => {
  const plan = twoStoreys();
  const before = structuredClone(plan);
  addLevelTo(plan, { copyFrom: 'L0' }, ids());
  removeLevelFrom(plan, 'L1');
  updateLevelIn(plan, 'L1', { name: 'Attic', height: 3 });
  setRoofIn(plan, { type: 'gable', pitch: 30, overhang: 0.3 });
  assert.deepEqual(plan, before);
});

test('buildingExtent of no levels is zero', () => {
  assert.deepEqual(buildingExtent([]), { top: 0, bottom: 0, height: 0 });
});

test('copying a level gives the copied pieces groups of their own, never the original group', () => {
  const plan = twoStoreys();
  plan.items.push(
    { ...plan.items[0], id: 'g1', group: 'grp' },
    { ...plan.items[0], id: 'g2', group: 'grp' },
  );
  const { plan: out, id } = addLevelTo(plan, { copyFrom: 'L0' }, ids());
  const copies = out.items.filter((i) => i.level === id && i.group);
  assert.equal(copies.length, 2);
  assert.equal(copies[0].group, copies[1].group);
  assert.notEqual(copies[0].group, 'grp');
  assert.equal(
    out.items.filter((i) => i.group === 'grp').length,
    2,
    'the original group is untouched',
  );
});
