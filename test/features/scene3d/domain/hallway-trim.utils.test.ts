import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DADO_H, hallTrim, type TrimBox } from '@/features/scene3d/domain/hallway-trim.utils';
import { facadeFlat } from '@test/features/plans/domain/hallway.fixture';
import { STAIR_DOOR_W, hallwayOf, type Hallway } from '@/features/plans/domain/hallway.utils';
import { WALL_CUT_H, WALL_H } from '@/features/plans/domain/geometry.utils';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

const hallOf = (quarters: number, end: 'left' | 'right' | 'auto', elevation = 1): Hallway => {
  const h = hallwayOf(facadeFlat(quarters, elevation, { stairDoor: { end } }));
  assert.ok(h);
  return h;
};
const tops = (boxes: TrimBox[]) => boxes.map((b) => b.y + b.sy / 2);

test('the trim never crosses the stairwell doorway, at either end and on every facade', () => {
  for (const quarters of [0, 1, 2, 3])
    for (const end of ['left', 'right'] as const) {
      const h = hallOf(quarters, end);
      assert.equal(h.exit.clear, true);
      const trim = hallTrim(h, WALL_H);
      const xe = h.stairEnd === 1 ? h.x1 : h.x0;
      const zc = h.face + h.depth / 2;
      const atEnd = (b: TrimBox) => Math.abs(b.x - xe) < 0.02 && b.sz > b.sx; // a plate on the stairwell end wall
      for (const boxes of [trim.skirt, trim.dado, trim.rail]) {
        const plates = boxes.filter(atEnd);
        assert.equal(plates.length, 2, `${quarters} ${end}: a plate each side of the door`);
        for (const b of plates) {
          const [z0, z1] = [b.z - b.sz / 2, b.z + b.sz / 2];
          assert.ok(
            z1 <= zc - STAIR_DOOR_W / 2 + 0.02 || z0 >= zc + STAIR_DOOR_W / 2 - 0.02,
            `${quarters} ${end}: plate ${z0}..${z1} clear of the doorway`,
          );
        }
      }
    }
});

test('the other end wall and a shut doorway keep one plate along the whole wall', () => {
  const h = hallOf(0, 'left');
  const trim = hallTrim(h, WALL_H);
  const other = trim.dado.filter((b) => Math.abs(b.x - h.x0) < 0.02 && b.sz > b.sx);
  assert.equal(other.length, 1);
  near(other[0].sz, h.depth);
  const blocked = facadeFlat(0, 1, { stairDoor: { end: 'left' } });
  blocked.walls.push({ id: 'x', a: { x: 2, y: -3 }, b: { x: 2, y: 0 }, style: 'plaster' });
  const shut = hallwayOf(blocked);
  assert.ok(shut);
  assert.equal(shut.exit.clear, false);
  const wall = hallTrim(shut, WALL_H).dado.filter(
    (b) => Math.abs(b.x - (shut.stairEnd === 1 ? shut.x1 : shut.x0)) < 0.02 && b.sz > b.sx,
  );
  assert.equal(wall.length, 1, 'a painted door has a whole wall behind it');
});

test('at the cut-away height the trim stays under the top of the wall and has no rail or paint above it', () => {
  for (const quarters of [0, 1, 2, 3]) {
    const h = hallOf(quarters, 'auto');
    const cut = hallTrim(h, WALL_CUT_H);
    for (const b of [...cut.skirt, ...cut.dado]) assert.ok(b.y + b.sy / 2 <= WALL_CUT_H + 1e-9);
    assert.deepEqual(cut.rail, []);
    assert.deepEqual(cut.upper, []);
    assert.ok(cut.dado.length > 0 && cut.skirt.length > 0, 'the band is still there');
    for (const b of cut.dado) near(b.y + b.sy / 2, WALL_CUT_H);
  }
});

test('at full height the band ends at the rail, which sits on it, and the paint above runs to the top', () => {
  const h = hallOf(0, 'auto');
  const trim = hallTrim(h, WALL_H);
  for (const top of tops(trim.dado)) near(top, DADO_H);
  assert.ok(trim.rail.length === trim.dado.length);
  for (const b of trim.rail) near(b.y - b.sy / 2, DADO_H);
  assert.ok(trim.upper.length > 0);
  for (const top of tops(trim.upper)) near(top, WALL_H);
  for (const b of trim.upper) assert.ok(b.y - b.sy / 2 >= DADO_H, 'paint starts above the rail');
});
