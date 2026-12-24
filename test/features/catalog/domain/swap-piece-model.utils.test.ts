import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { cleanPiece, type SketchfabSource } from '@/features/catalog/domain/custom-catalog.utils';
import {
  budgetLinesOf,
  fitToFootprint,
  optimiseSummary,
  planSwap,
  swapProblem,
} from '@/features/catalog/domain/swap-piece-model.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';

const UID = '0123456789abcdef0123456789abcdef';
const source: SketchfabSource = { type: 'sketchfab', id: UID, name: 'Sofa', license: 'cc0' };
const def = (over: Partial<Def> = {}): Def => ({
  label: 'Sofa',
  brand: 'IKEA',
  cat: 'Living',
  w: 2,
  d: 1,
  h: 0.9,
  parts: [],
  ...over,
});
const item = { kind: 'sofa', w: 2, d: 1, h: 0.9, x: 3, y: 4, rot: 0 };
const model = { id: 'm_x', ext: 'glb' as const, bytes: 10 };
const swap = (over: Partial<Parameters<typeof planSwap>[0]> = {}) =>
  planSwap({
    item,
    def: def(),
    native: { x: 4, y: 1.8, z: 1 },
    model,
    name: 'Cosy sofa',
    source,
    kind: 'my_cosy-sofa_abcd',
    now: 5,
    ...over,
  });

test('a model is scaled uniformly to fit the footprint, never stretched', () => {
  // wider than deep: the width is the tight side (2 / 4 = 0.5)
  assert.deepEqual(fitToFootprint({ x: 4, y: 1.8, z: 1 }, { w: 2, d: 1, h: 0.9 }), {
    w: 2,
    d: 0.5,
    h: 0.9,
  });
  // tall and thin: the height is the tight side
  const tall = fitToFootprint({ x: 0.2, y: 3, z: 0.2 }, { w: 1, d: 1, h: 1.5 })!;
  assert.deepEqual(tall, { w: 0.1, d: 0.1, h: 1.5 });
});

test('a model smaller than the box is made bigger to fill it, keeping its proportions', () => {
  const fit = fitToFootprint({ x: 1, y: 1, z: 2 }, { w: 4, d: 4, h: 4 })!;
  assert.deepEqual(fit, { w: 2, d: 4, h: 2 });
  assert.ok(Math.abs(fit.w / fit.d - 0.5) < 1e-9);
});

test('the fitted size never goes past the box (rounded down)', () => {
  const box = { w: 0.777, d: 0.555, h: 0.333 };
  const fit = fitToFootprint({ x: 0.31, y: 0.77, z: 0.13 }, box)!;
  assert.ok(fit.w <= box.w && fit.d <= box.d && fit.h <= box.h);
});

test('a model or box without a usable size cannot be fitted', () => {
  const box = { w: 1, d: 1, h: 1 };
  assert.equal(fitToFootprint({ x: 0, y: 1, z: 1 }, box), null);
  assert.equal(fitToFootprint({ x: 1, y: Number.NaN, z: 1 }, box), null);
  assert.equal(fitToFootprint({ x: 1, y: 1, z: 1 }, { ...box, h: 0 }), null);
  assert.equal(fitToFootprint({ x: 1, y: 1, z: Infinity }, box), null);
});

test('swapping changes only the kind and the size, so the rest of the item stays', () => {
  const r = swap();
  assert.ok('piece' in r);
  assert.deepEqual(r.patch, { kind: 'my_cosy-sofa_abcd', w: 2, d: 0.5, h: 0.9 });
  assert.deepEqual(Object.keys(r.patch).sort(), ['d', 'h', 'kind', 'w']);
  assert.equal(r.piece.kind, r.patch.kind);
  assert.equal(r.piece.model?.id, 'm_x');
  assert.deepEqual(r.piece.source, source);
  assert.match(r.piece.tags ?? '', /cosy sofa/i);
  assert.match(r.piece.tags ?? '', /sofa/i);
  // the piece is a stored-valid piece
  assert.deepEqual(cleanPiece(JSON.parse(JSON.stringify(r.piece))), r.piece);
});

test('the model fits the size the person gave the placed piece, not the catalog size', () => {
  const r = swap({ item: { ...item, w: 1, d: 1, h: 0.4 } });
  assert.ok('piece' in r);
  assert.ok(r.patch.w <= 1 && r.patch.d <= 1 && r.patch.h <= 0.4);
});

test('a lamp keeps its light, at the same share of its height', () => {
  const r = swap({
    def: def({ h: 1, light: { y: 0.8, color: '#ffeecc' } }),
    item: { ...item, h: 1 },
  });
  assert.ok('piece' in r);
  assert.equal(r.piece.light?.color, '#ffeecc');
  assert.ok(Math.abs((r.piece.light?.y ?? 0) - 0.8 * r.piece.h) < 1e-9);
});

test('cars, wall pieces, stairs and other special pieces are not swapped', () => {
  for (const special of [
    def({ wall: true }),
    def({ pillar: true, solid: true }),
    def({ stair: 'up' }),
    def({ lift: { lo: 0.7, hi: 1.2, pad: [0, 0, 0] } }),
  ])
    assert.ok(swapProblem(item, special));
  assert.ok(swapProblem({ kind: 'car_mitsubishi_outlander' }, def()));
  assert.ok(swapProblem({ ...item, mount: { rack: 'r', u: 1 } }, def()));
  assert.equal(swapProblem(item, def()), null);
  assert.equal(swapProblem(item, def({ model: { id: 'm_old' } })), null); // a model piece may be replaced by another
  assert.ok('problem' in swap({ def: def({ wall: true }) }));
});

test('a model without a size is refused with a sentence, nothing is made', () => {
  const r = swap({ native: { x: 0, y: 0, z: 0 } });
  assert.ok('problem' in r);
  assert.match(r.problem, /size/);
});

test('the budget lists each placed model once with its copies', () => {
  const piece = (kind: string, id?: string) => ({
    kind,
    name: kind,
    ...(id ? { model: { id, ext: 'glb' as const, bytes: 1 } } : {}),
  });
  const lines = budgetLinesOf(
    [piece('my_a', 'm_a'), piece('my_b', 'm_b'), piece('my_built'), piece('my_c', 'm_a')],
    [
      { kind: 'my_a' },
      { kind: 'my_a' },
      { kind: 'my_b' },
      { kind: 'my_built' },
      { kind: 'sofa' },
      { kind: 'my_c' },
    ],
  );
  assert.deepEqual(lines, [
    { id: 'm_a', name: 'my_a', copies: 3 },
    { id: 'm_b', name: 'my_b', copies: 1 },
  ]);
  assert.deepEqual(budgetLinesOf([piece('my_a', 'm_a')], []), []);
  assert.deepEqual(budgetLinesOf([], [{ kind: 'sofa' }]), []);
});

test('the optimiser summary says triangles, picture size and memory before and after', () => {
  const stats = (over: Partial<ModelStats>): ModelStats => ({
    triangles: 0,
    farTriangles: null,
    drawCalls: 1,
    materials: 1,
    textures: 1,
    textureBytes: 0,
    textureMax: 0,
    fileBytes: 0,
    ...over,
  });
  assert.equal(
    optimiseSummary(
      stats({ triangles: 12000, textureMax: 2048, textureBytes: 12 * 1024 * 1024 }),
      stats({ triangles: 4436, textureMax: 1024, textureBytes: 3.6 * 1024 * 1024 }),
    ),
    '12k to 4.4k triangles, textures 2048 px to 1024 px, 12 MB to 3.6 MB in memory',
  );
  assert.equal(
    optimiseSummary(stats({ triangles: 900 }), stats({ triangles: 800 })),
    '900 to 800 triangles, 0 KB to 0 KB in memory',
  );
});
