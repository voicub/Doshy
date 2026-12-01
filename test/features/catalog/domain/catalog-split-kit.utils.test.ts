import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { applySplits } from '@/features/catalog/domain/catalog-split-kit.utils';
import { b } from '@/features/catalog/domain/parts-kit.utils';

const bed: Def = {
  label: 'Bed',
  brand: 'Generic',
  cat: 'Bedroom',
  w: 1,
  d: 2,
  h: 1.2,
  parts: [
    b(0, 0.25, 0, 1, 0.5, 2, '#fff'), // frame
    b(0, 0.5, -0.9, 1, 1, 0.2, '#eee'), // headboard
    b(-0.25, 0.6, -0.5, 0.4, 0.1, 0.3, '#aaa'), // pillow
    b(0.25, 0.6, -0.5, 0.4, 0.1, 0.3, '#aaa'), // same pillow
    b(0, 0.7, 0.5, 0.8, 0.04, 0.6, '#c19a6b', { spin: { axis: 'y', rpm: 1, pivot: 0.7 } }), // throw
    b(0.4, 1, 0.9, 0.1, 0.4, 0.1, '#222'), // lamp
  ],
  light: { y: 0.7, color: '#fff' },
};
const spec = (lift: Parameters<typeof applySplits>[1][number]['lift']) => [
  { kind: 'bed', carcass: { kind: 'bed_empty', label: 'Bed, empty' }, lift },
];

test('a lifted group becomes its own item standing on its base, with the offset that puts it back', () => {
  const out = applySplits(
    { bed },
    spec([{ kind: 'bed_throw', label: 'Throw', parts: [4], light: true }]),
  );
  const t = out.bed_throw;
  assert.deepEqual([t.w, t.d, t.h], [0.8, 0.6, 0.04]);
  assert.deepEqual(t.parts[0].p, [0, 0.02, 0]);
  assert.equal(t.parts[0].spin?.pivot, 0.02); // the hinge keeps its place relative to the item base
  assert.equal(out.bed.splitInto?.[1].elev, 0.68);
  assert.equal(out.bed.splitInto?.[1].dy, 0.5);
  assert.equal(t.light?.y, 0.02);
  assert.equal(t.legacy, true);
});

test('the carcass keeps the footprint, drops the lifted parts and shrinks to what is left', () => {
  const out = applySplits({ bed }, spec([{ kind: 'bed_lamp', label: 'Lamp', parts: [5] }]));
  assert.equal(out.bed_empty.parts.length, 5);
  assert.deepEqual([out.bed_empty.w, out.bed_empty.d], [1, 2]);
  assert.equal(out.bed_empty.h, 1);
  assert.equal(out.bed_empty.legacy, undefined);
  assert.equal(out.bed_empty.splitInto, undefined);
  assert.equal(out.bed.legacy, true);
  assert.equal(out.bed.splitInto?.[0].kind, 'bed_empty');
  assert.equal(out.bed.parts.length, 6, 'the legacy piece is untouched');
});

test('two identical groups under one kind share it; a different group under it throws', () => {
  const lift = (i: number) => ({ kind: 'bed_pillow', label: 'Pillow', parts: [i] });
  const out = applySplits({ bed }, spec([lift(2), lift(3)]));
  assert.deepEqual(
    out.bed.splitInto?.slice(1).map((s) => [s.kind, s.dx]),
    [
      ['bed_pillow', -0.25],
      ['bed_pillow', 0.25],
    ],
  );
  assert.throws(() => applySplits({ bed }, spec([lift(2), { ...lift(4) }])), /differs/);
});

test('a part cannot be lifted twice, a group cannot be empty and the carcass cannot be empty', () => {
  const l = (parts: number[]) => ({ kind: 'k' + parts.join(''), label: 'x', parts });
  assert.throws(() => applySplits({ bed }, spec([l([2]), l([2, 3])])), /twice/);
  assert.throws(
    () => applySplits({ bed }, spec([{ kind: 'n', label: 'x', parts: () => false }])),
    /no part/,
  );
  assert.throws(() => applySplits({ bed }, spec([l([0, 1, 2, 3, 4, 5])])), /nothing left/);
});

test('a predicate selects parts and a lifted item is offered only when asked', () => {
  const out = applySplits(
    { bed },
    spec([
      { kind: 'p', label: 'Pillows', parts: (p) => p.c === '#aaa', offer: true, entity: true },
    ]),
  );
  assert.equal(out.p.parts.length, 2);
  assert.equal(out.p.legacy, undefined);
  assert.equal(out.bed.splitInto?.[1].entity, true);
});

test('a wall piece keeps its mounting heights and its elevation stays 0', () => {
  const shelf: Def = { ...bed, wall: true, light: undefined };
  const out = applySplits(
    { bed: shelf },
    spec([{ kind: 'bed_throw', label: 'Throw', parts: [4] }]),
  );
  assert.equal(out.bed_throw.parts[0].p[1], 0.7);
  assert.equal(out.bed_throw.wall, true);
  assert.equal(out.bed.splitInto?.[1].elev, undefined);
});

test('a floor lift does not perch and can change brand; a fitted carcass is centred on its own parts, stays on the floor and reuses a lifted kind', () => {
  const out = applySplits({ bed }, [
    {
      kind: 'bed',
      carcass: { kind: 'bed_frame', label: 'Frame', fit: true, hidden: true },
      lift: [
        { kind: 'bed_lamp', label: 'Lamp', parts: [5], floor: true, brand: 'Other', offer: true },
        { kind: 'bed_pillows', label: 'Pillow', parts: [2], offer: true },
        { kind: 'bed_pillows', label: 'Pillow', parts: [3], offer: true },
        { kind: 'bed_throw', label: 'Throw', parts: [4] },
      ],
    },
  ]);
  assert.equal(out.bed_lamp.perch, undefined);
  assert.equal(out.bed_lamp.brand, 'Other');
  assert.equal(out.bed_pillows.perch, true);
  assert.equal(out.bed_pillows.brand, 'Generic');
  const frame = out.bed_frame;
  assert.equal(frame.legacy, true); // hidden remnant
  assert.deepEqual([frame.w, frame.d], [1, 2]); // frame and headboard: the footprint of its own parts
  assert.equal(out.bed.splitInto?.[0].elev, undefined); // grounded: the frame box starts at y = 0
  assert.deepEqual([out.bed.splitInto?.[0].dx, out.bed.splitInto?.[0].dy], [0, 0]);
});

test('a fitted carcass smaller than the legacy footprint carries its offset, and two identical racks become one kind', () => {
  const pair: Def = {
    ...bed,
    w: 2,
    d: 0.4,
    h: 1,
    wall: true,
    light: undefined,
    parts: [b(-0.5, 1, 0, 0.6, 0.1, 0.3, '#aaa'), b(0.5, 1, 0, 0.6, 0.1, 0.3, '#aaa')],
  };
  const out = applySplits({ pair }, [
    {
      kind: 'pair',
      carcass: { kind: 'one', label: 'One', fit: true, hidden: true },
      lift: [{ kind: 'one', label: 'One', parts: [1] }],
    },
  ]);
  assert.deepEqual(out.pair.splitInto, [
    { kind: 'one', dx: -0.5, dy: 0 },
    { kind: 'one', dx: 0.5, dy: 0 },
  ]);
  assert.deepEqual([out.one.w, out.one.d], [0.6, 0.3]);
  assert.equal(out.one.wall, true);
  assert.throws(
    () =>
      applySplits(
        { pair: { ...pair, parts: [pair.parts[0], b(0.5, 1, 0, 0.7, 0.1, 0.3, '#aaa')] } },
        [
          {
            kind: 'pair',
            carcass: { kind: 'one', label: 'One', fit: true },
            lift: [{ kind: 'one', label: 'One', parts: [1] }],
          },
        ],
      ),
    /differs from its first use/,
  );
});
