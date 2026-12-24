import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CATALOG, type Def, type Part } from '@/features/catalog/domain/catalog.utils';
import {
  MAX_PICK_BOXES,
  boxesOfDef,
  buildEntry,
  mergeBoxes,
  partBox,
  type ItemLike,
  type LBox,
} from '@/features/plan-editor/domain/pick-entry.utils';

const box = (w: number, d: number, h: number, extra: Partial<Part> = {}): Part => ({
  p: [0, h / 2, 0],
  s: [w, h, d],
  c: '#fff',
  ...extra,
});
const item = (
  id: string,
  x: number,
  y: number,
  d: Def,
  extra: Partial<ItemLike> = {},
): ItemLike => ({ id, x, y, rot: 0, w: d.w, d: d.d, h: d.h, ...extra });

// ---- boxes from parts ------------------------------------------------------------------------------------------------------

test('partBox skips details, glow, thin glass and specks, keeps the rest', () => {
  assert.equal(partBox(box(1, 1, 1, { detail: 2 })), null);
  assert.equal(partBox(box(1, 1, 1, { glow: true })), null);
  assert.equal(partBox(box(1, 0.02, 1, { glass: true })), null);
  assert.ok(partBox(box(1, 0.2, 1, { glass: true })));
  assert.equal(partBox(box(0.03, 0.03, 0.03)), null);
  assert.ok(partBox(box(0.02, 0.9, 0.02)), 'a thin but tall leg is long enough');
  assert.deepEqual(partBox(box(2, 1, 0.5)), { c: [0, 0.25, 0], h: [1, 0.25, 0.5] });
});

test('a turned part is boxed by its axis-aligned extent', () => {
  const b = partBox({ p: [0, 1, 0], s: [2, 0.2, 0.2], c: '#fff', r: [0, 0, Math.PI / 2] })!; // a long bar stood on end
  assert.ok(Math.abs(b.h[0] - 0.1) < 1e-9 && Math.abs(b.h[1] - 1) < 1e-9);
});

test('mergeBoxes drops contained boxes and merges the cheapest pairs down to the cap', () => {
  const big: LBox = { c: [0, 0, 0], h: [1, 1, 1] };
  const small: LBox = { c: [0.2, 0, 0], h: [0.1, 0.1, 0.1] };
  assert.equal(mergeBoxes([big, small]).length, 1);
  const row: LBox[] = Array.from({ length: 30 }, (_, i) => ({ c: [i, 0, 0], h: [0.3, 0.3, 0.3] }));
  const merged = mergeBoxes(row);
  assert.equal(merged.length, MAX_PICK_BOXES);
  const lo = Math.min(...merged.map((b) => b.c[0] - b.h[0]));
  const hi = Math.max(...merged.map((b) => b.c[0] + b.h[0]));
  assert.ok(lo <= -0.3 + 1e-9 && hi >= 29.3 - 1e-9, 'the union still covers every part');
});

test('every catalog piece gets 1..12 pick boxes (models, cars and glass-only pieces use the whole box)', () => {
  let counted = 0;
  for (const d of Object.values(CATALOG)) {
    const boxes = boxesOfDef(d);
    if (boxes) {
      counted++;
      assert.ok(boxes.length >= 1 && boxes.length <= MAX_PICK_BOXES, d.label);
    }
    const e = buildEntry(d, item('x', 0, 0, d), 0, 0);
    assert.ok(e.boxes.length >= 1 && e.boxes.length <= MAX_PICK_BOXES);
  }
  assert.ok(counted > 500);
});

test('a tilted piece is picked by the box that holds it as drawn, an upright one is unchanged', () => {
  const d: Def = { ...CATALOG.of_chair_ergo_black };
  const up = buildEntry(d, item('u', 1, 1, d), 0, 0);
  assert.deepEqual(buildEntry(d, item('u', 1, 1, d, { rx: 0, rz: 0 }), 0, 0), up);
  const flat = buildEntry(d, item('t', 1, 1, d, { rx: 90, elev: 0.5 }), 0, 0);
  assert.equal(flat.boxes.length, 1);
  assert.deepEqual(flat.boxes[0], flat.whole);
  assert.ok(Math.abs(flat.base - 0.5) < 1e-9, 'it starts at its base plane');
  assert.ok(Math.abs(flat.top - (0.5 + d.w / 2)) < 1e-9 || flat.top > flat.base);
  assert.ok(
    flat.whole.h[2] > d.d / 2 + 0.01 || flat.whole.h[2] >= d.h / 2 - 1e-9,
    'it reaches out along its height',
  );
});
