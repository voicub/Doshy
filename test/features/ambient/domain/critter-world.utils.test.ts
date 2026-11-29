import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { standable } from '@/features/ambient/domain/critter-step.utils';
import { buildWorld } from '@/features/ambient/domain/critter-world.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

const dog = CATALOG.an_dog_labrador;
const spec = dog.critter!;

// ---------- reading the plan ----------

const wallOf = (id: string, ax: number, ay: number, bx: number, by: number) => ({
  id,
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  style: 'plaster' as const,
});
const itemOf = (o: Partial<Item> & { id: string; kind: string }): Item => ({
  x: 0,
  y: 0,
  rot: 0,
  w: 1,
  d: 1,
  h: 1,
  ...o,
});
const planOf = (items: Item[], extra: Partial<Plan> = {}): Plan =>
  ({ walls: [], openings: [], rooms: [], items, ...extra }) as Plan;

test("the world is read in the animal's own frame: a wall in front is in front, whatever the dog's rotation", () => {
  const home = itemOf({ id: 'd', kind: 'an_dog_labrador', x: 5, y: 5, rot: 0 });
  const wall = wallOf('w', 3, 6, 7, 6); // 1 m south of the dog (plan y grows south, the item's front is +z = south at rot 0)
  const near = buildWorld(planOf([home], { walls: [wall] }), home, spec, 2, CATALOG);
  assert.equal(near.boxes.length, 1);
  assert.ok(Math.abs(near.boxes[0].z - 1) < 1e-6 && Math.abs(near.boxes[0].x) < 1e-6);
  const turned = { ...home, rot: 90 }; // turned a quarter: its front now points west, so the south wall is on its left (+x or -x)
  const b2 = buildWorld(planOf([turned], { walls: [wall] }), turned, spec, 2, CATALOG).boxes[0];
  assert.ok(Math.abs(b2.z) < 1e-6 && Math.abs(Math.abs(b2.x) - 1) < 1e-6, `${b2.x}, ${b2.z}`);
  assert.equal(standable(near, 2, 0.2, 0, 0.9), false, 'touching the wall');
  assert.equal(standable(near, 2, 0.2, 0, 0.5), true);
});

test('the world has solid furniture, but not rugs, shelves above the floor, or other animals; a run is a pen; a kennel is a shelter', () => {
  const home = itemOf({ id: 'd', kind: 'an_dog_labrador', x: 0, y: 0 });
  const items = [
    home,
    itemOf({ id: 'sofa', kind: 'dining_table', x: 1, y: 0, w: 2, d: 0.9, h: 0.8 }),
    itemOf({ id: 'rug', kind: 'dc_rug_round_120', x: -1, y: 0, w: 1, d: 1, h: 0.02 }),
    itemOf({ id: 'cat', kind: 'an_cat', x: 0.5, y: 0.5, w: 0.3, d: 0.5, h: 0.3 }),
    itemOf({ id: 'lifted', kind: 'dining_table', x: 0, y: 1, w: 0.5, d: 0.5, h: 0.9, elev: 0.75 }),
    itemOf({ id: 'k', kind: 'an_kennel_m', x: 0, y: 1.5, w: 0.7, d: 1, h: 0.8 }),
  ].filter((i) => CATALOG[i.kind]);
  const w = buildWorld(planOf(items), home, spec, 2, CATALOG);
  const ids = w.boxes.length;
  assert.ok(ids >= 2, `sofa and kennel block, got ${ids}`);
  assert.equal(standable(w, 2, 0, -1, 0), true, 'walks over the rug');
  assert.equal(standable(w, 2, 0, 0.5, 0.5), true, 'another animal is not a wall');
  assert.ok(w.shelters.length === 1 && w.spots.length === 1, 'the kennel is a shelter and a spot');
  const hen = itemOf({ id: 'h', kind: 'an_hen', x: 0, y: 0, w: 0.3, d: 0.4, h: 0.4 });
  const run = itemOf({ id: 'r', kind: 'an_chicken_run', x: 0, y: 0, w: 3, d: 2, h: 1.8 });
  const penned = buildWorld(planOf([hen, run]), hen, CATALOG.an_hen.critter!, 2, CATALOG);
  assert.ok(
    penned.pen && Math.abs(penned.pen.hx - 1.5) < 1e-6 && Math.abs(penned.pen.hz - 1) < 1e-6,
  );
  assert.equal(penned.boxes.length, 0, 'the pen is not an obstacle');
});

test('an animal inside a room stays indoors; one on a lawn stays out of the house', () => {
  const room = {
    id: 'r',
    name: 'Living',
    x: 0,
    y: 0,
    w: 4,
    h: 3,
    color: '#fff',
    floor: 'wood' as const,
  };
  const inside = itemOf({ id: 'd1', kind: 'an_dog_labrador', x: 2, y: 1.5 });
  const outside = itemOf({ id: 'd2', kind: 'an_dog_labrador', x: 6, y: 1.5 });
  const a = buildWorld(planOf([inside], { rooms: [room] }), inside, spec, 2, CATALOG);
  const b = buildWorld(planOf([outside], { rooms: [room] }), outside, spec, 2, CATALOG);
  assert.equal(a.indoor, true);
  assert.equal(b.indoor, false);
  assert.equal(standable(b, 2, 0.1, -3, 0), false, 'that is the living room');
  assert.equal(standable(b, 2, 0.1, 1, 0), true);
});

test('garden ponds (Plan.ground water) are walked around, except by ducks', () => {
  const home = itemOf({ id: 'd', kind: 'an_dog_labrador', x: 0, y: 0 });
  const pond = { id: 'p', x: 0.5, y: -0.5, w: 1.5, h: 1, kind: 'water' as const };
  const w = buildWorld(planOf([home], { ground: [pond] }), home, spec, 2, CATALOG);
  assert.equal(standable(w, 2, 0, 1.2, 0), false, 'in the pond');
  assert.equal(standable(w, 2, 0, -0.5, 0), true);
  const duck = itemOf({ id: 'k', kind: 'an_duck', x: 0, y: 0 });
  assert.equal(
    standable(
      buildWorld(planOf([duck], { ground: [pond] }), duck, CATALOG.an_duck.critter!, 2, CATALOG),
      2,
      0,
      1.2,
      0,
    ),
    true,
    'a duck swims',
  );
});
