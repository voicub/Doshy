import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import type { SketchfabSource } from '@/features/catalog/domain/custom-catalog.utils';
import {
  clothRoleOf,
  fitCurtain,
  flushCentre,
  forwardOf,
  isCurtainPiece,
} from '@/features/catalog/domain/swap-curtain.utils';
import { planSwap, swapProblem } from '@/features/catalog/domain/swap-piece-model.utils';
import { hitsWall, mountOnWall } from '@/features/plan-editor/domain/placement.utils';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import type { Item, Wall } from '@/features/plans/domain/plan.model';

const CURTAINS = [
  'lv_sheer_curtain_door',
  'of_curtain_grey_sheer',
  'of_curtain_dark',
  'kt_patio_door_sheer',
];
const UID = '0123456789abcdef0123456789abcdef';
const source: SketchfabSource = { type: 'sketchfab', id: UID, name: 'Drape', license: 'cc0' };
const model = { id: 'm_x', ext: 'glb' as const, bytes: 10 };
const H = WALL_T / 2;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({
  id: `${x1},${y1}-${x2},${y2}`,
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
  style: 'plaster',
});
const room = [wall(0, 0, 6, 0), wall(6, 0, 6, 4), wall(6, 4, 0, 4), wall(0, 4, 0, 0)];

const curtain = (kind: string, over: Partial<Item> = {}): Item => ({
  id: 'c1',
  kind,
  x: 3,
  y: 2,
  rot: 0,
  w: 1.4,
  d: 0.35,
  h: 2.4,
  ...over,
});
const swap = (item: Item, native = { x: 2, y: 2.4, z: 0.2 }) =>
  planSwap({
    item,
    def: CATALOG[item.kind],
    native,
    model,
    name: 'Grey drape',
    source,
    kind: 'my_grey-drape_abcd',
    now: 5,
  });
const first = (pred: (d: Def, k: string) => boolean) =>
  Object.entries(CATALOG).find(([k, d]) => pred(d, k));

describe('what a swap accepts', () => {
  test('the catalog curtains are real curtains, wall pieces or not', () => {
    for (const kind of CURTAINS) {
      assert.ok(CATALOG[kind], kind);
      assert.ok(isCurtainPiece({ kind }, CATALOG[kind]), kind);
      assert.equal(swapProblem({ kind }, CATALOG[kind]), null, kind);
    }
  });

  test('a real-model curtain (def.cloth) may be swapped again, even though it is a wall piece', () => {
    const def: Def = {
      label: 'Drape',
      brand: 'Generic',
      cat: 'Decor',
      w: 1,
      d: 0.1,
      h: 2,
      parts: [],
      wall: true,
      cloth: { role: 'plain', gather: 'auto', hangFromTop: true },
    };
    assert.equal(swapProblem({ kind: 'my_drape_abcd' }, def), null);
    assert.match(
      swapProblem({ kind: 'my_x' }, { ...def, cloth: undefined }) ?? '',
      /keeps its own look/,
    );
  });

  test('everything else that does more than stand there is still refused with the old sentence', () => {
    const car = first((d) => !!d.car);
    const wallTv = first((d, k) => !!d.wall && /tv/i.test(`${k} ${d.label}`));
    const shelf = first((d, k) => !!d.wall && /shelf|shelves/i.test(`${k} ${d.label}`));
    const stairs = first((d) => !!d.stair);
    const lift = first((d) => !!d.lift);
    const rack = first((d) => !!d.rack);
    const gear = first((d) => !!d.gear);
    const pillar = first((d) => !!d.pillar);
    for (const found of [wallTv, shelf, stairs, lift, rack, gear, pillar]) {
      assert.ok(found);
      assert.match(swapProblem({ kind: found[0] }, found[1]) ?? '', /keeps its own look/, found[0]);
    }
    assert.ok(car);
    assert.match(swapProblem({ kind: car[0] }, car[1]) ?? '', /exact/);
    const [kind, def] = first(
      (d) => !d.wall && !d.car && !d.stair && !d.lift && !d.rack && !d.gear,
    )!;
    assert.match(
      swapProblem({ kind, mount: { rack: 'r', u: 1 } }, def) ?? '',
      /keeps its own look/,
    );
  });
});

describe('fitCurtain', () => {
  test('width and height are the opening, the depth keeps the model proportions on the tight side', () => {
    // width is tight: 1.4 / 2 = 0.7, height 2.4 / 2.4 = 1
    const fit = fitCurtain({ x: 2, y: 2.4, z: 0.2 }, { w: 1.4, d: 0.35, h: 2.4 })!;
    assert.equal(fit.w, 1.4);
    assert.equal(fit.h, 2.4);
    near(fit.d, 0.14);
  });

  test('the depth never goes past the old piece or under 2 cm', () => {
    assert.equal(fitCurtain({ x: 1, y: 1, z: 5 }, { w: 1, d: 0.3, h: 1 })!.d, 0.3);
    assert.equal(fitCurtain({ x: 1, y: 1, z: 0.001 }, { w: 1, d: 0.3, h: 1 })!.d, 0.02);
  });

  test('a model or opening without a usable size gives nothing', () => {
    const box = { w: 1, d: 0.1, h: 2 };
    assert.equal(fitCurtain({ x: 0, y: 1, z: 1 }, box), null);
    assert.equal(fitCurtain({ x: 1, y: Number.NaN, z: 1 }, box), null);
    assert.equal(fitCurtain({ x: 1, y: 1, z: 1 }, { ...box, h: 0 }), null);
    assert.equal(fitCurtain({ x: 1, y: 1, z: Infinity }, box), null);
  });
});

describe('the front of an item', () => {
  test('rot turns clockwise in plan view and the front is (-sin, cos)', () => {
    const f = (rot: number) => {
      const v = forwardOf(rot);
      return [Math.round(v.x) + 0, Math.round(v.y) + 0]; // + 0 turns -0 into 0
    };
    assert.deepEqual(f(0), [0, 1]);
    assert.deepEqual(f(90), [-1, 0]);
    assert.deepEqual(f(180), [0, -1]);
    assert.deepEqual(f(270), [1, 0]);
  });

  // mountOnWall is how the editor hangs a wall piece: back to the wall, front into the room, flush. The helper must agree with it.
  test('a curtain stays flush on the wall at every turn when its depth changes', () => {
    const starts = [
      { x: 3, y: 4 - H - 0.3 }, // south wall, faces north
      { x: H + 0.4, y: 2 }, // west wall
      { x: 6 - H - 0.4, y: 2 }, // east wall
      { x: 3, y: H + 0.4 }, // north wall
    ];
    for (const s of starts) {
      const hung = mountOnWall({ ...s, w: 1.4, d: 0.35, rot: 0 }, room);
      const item = curtain('of_curtain_grey_sheer', { x: hung.x, y: hung.y, rot: hung.rot });
      const r = swap(item);
      assert.ok('piece' in r);
      const next = { x: r.patch.x ?? item.x, y: r.patch.y ?? item.y, rot: hung.rot };
      assert.ok(r.patch.d < 0.35);
      const again = mountOnWall({ ...next, w: r.patch.w, d: r.patch.d, rot: next.rot }, room);
      near(again.x, next.x);
      near(again.y, next.y);
      assert.equal(hitsWall({ ...next, w: r.patch.w, d: r.patch.d }, room), false);
      // and without the shift it would have floated away from the wall
      const unshifted = mountOnWall(
        { x: item.x, y: item.y, w: 1.4, d: r.patch.d, rot: hung.rot },
        room,
      );
      assert.ok(Math.hypot(unshifted.x - item.x, unshifted.y - item.y) > 0.05);
    }
  });

  test('flushCentre moves along the front by half the change and not at all for no change', () => {
    const c = flushCentre({ x: 1, y: 1, rot: 0 }, 0.4, 0.2);
    near(c.x, 1);
    near(c.y, 0.9);
    assert.deepEqual(flushCentre({ x: 1, y: 1, rot: 33 }, 0.2, 0.2), { x: 1, y: 1 });
  });
});

describe('planSwap for a curtain', () => {
  test('makes a wall piece with a cloth spec, sized to the opening, and keeps the rest of the item', () => {
    const item = curtain('of_curtain_grey_sheer', {
      entity: 'cover.sheer',
      level: 'l2',
      elev: 0.1,
      params: { blackoutEntity: 'cover.blind', curtainInvert: true },
    });
    const r = swap(item);
    assert.ok('piece' in r);
    assert.equal(r.piece.wall, true);
    assert.deepEqual(r.piece.cloth, { role: 'sheer', gather: 'auto', hangFromTop: true });
    assert.equal(r.piece.w, 1.4);
    assert.equal(r.piece.h, 2.4);
    assert.deepEqual(Object.keys(r.patch).sort(), ['d', 'h', 'kind', 'w', 'x', 'y']);
    assert.equal(r.patch.kind, 'my_grey-drape_abcd');
    assert.equal(r.patch.w, 1.4);
    assert.equal(r.patch.h, 2.4);
    near(r.patch.d, 0.14);
    // rot 0: the front is +y, a thinner piece moves its centre toward the wall behind (north, y smaller)
    near(r.patch.x ?? 0, 3);
    near(r.patch.y ?? 0, 2 - (0.35 - 0.14) / 2);
    // entity, params, level and elevation are not in the patch, so they stay
    assert.equal('entity' in r.patch || 'params' in r.patch || 'level' in r.patch, false);
  });

  test('the same depth leaves the centre out of the patch', () => {
    const r = swap(curtain('of_curtain_grey_sheer', { d: 0.14 }), { x: 1.4, y: 2.4, z: 0.14 });
    assert.ok('piece' in r);
    assert.equal('x' in r.patch || 'y' in r.patch, false);
  });

  test('a sun-blocking curtain always says so on the item, other roles do not', () => {
    const dark = CATALOG.of_curtain_dark;
    const velvet = { ...dark, parts: dark.parts.filter((p) => p.layer !== 'sheer') };
    const r = planSwap({
      item: curtain('of_curtain_dark', { params: { a: 1 } }),
      def: velvet,
      native: { x: 2, y: 2.4, z: 0.2 },
      model,
      name: 'Heavy',
      source,
    });
    assert.ok('piece' in r);
    assert.deepEqual(r.patch.params, { a: 1, curtainRole: 'blackout' });
    const sheer = swap(curtain('of_curtain_grey_sheer'));
    assert.ok('piece' in sheer);
    assert.equal('params' in sheer.patch, false);
  });

  test('a model that cannot be sized is refused', () => {
    const r = swap(curtain('of_curtain_grey_sheer'), { x: 0, y: 0, z: 0 });
    assert.ok('problem' in r);
  });

  test('another wall piece is still refused', () => {
    const tv = first((d, k) => !!d.wall && /tv/i.test(`${k} ${d.label}`))!;
    assert.ok('problem' in swap(curtain(tv[0])));
  });
});

describe('the role a replaced curtain keeps', () => {
  test('a curtain with a sheer layer is sheer, even with a blackout layer too', () => {
    for (const kind of ['lv_sheer_curtain_door', 'of_curtain_grey_sheer'])
      assert.equal(clothRoleOf(curtain(kind), CATALOG[kind]), 'sheer', kind);
  });

  test('a curtain with the sun-blocking layer only is blackout', () => {
    const kind = 'of_curtain_dark';
    const dark = CATALOG[kind];
    assert.equal(clothRoleOf(curtain(kind), dark), 'sheer'); // it also has a net behind the velvet
    const velvetOnly = { ...dark, parts: dark.parts.filter((p) => p.layer !== 'sheer') };
    assert.equal(clothRoleOf(curtain(kind), velvetOnly), 'blackout');
  });

  test('an item linked only to a sun-blocking cover is blackout', () => {
    const kind = 'of_curtain_grey_sheer';
    const item = curtain(kind, { params: { blackoutEntity: 'cover.blind' } });
    assert.equal(clothRoleOf(item, CATALOG[kind]), 'blackout');
    assert.equal(clothRoleOf({ ...item, entity: 'cover.sheer' }, CATALOG[kind]), 'sheer');
  });

  test('a real-model curtain keeps its own role, params laid over it', () => {
    const def: Def = {
      label: 'D',
      brand: 'Generic',
      cat: 'Decor',
      w: 1,
      d: 0.1,
      h: 2,
      parts: [],
      wall: true,
      cloth: { role: 'plain', gather: 'auto', hangFromTop: true },
    };
    assert.equal(clothRoleOf({ kind: 'my_d_abcd' }, def), 'plain');
    assert.equal(
      clothRoleOf({ kind: 'my_d_abcd', params: { curtainRole: 'blackout' } }, def),
      'blackout',
    );
  });
});
