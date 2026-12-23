import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import {
  chipsThatFit,
  elevationOf,
  fitText,
  gridOf,
  MIN_ROW_COARSE_PX,
  MIN_ROW_PX,
  railW,
  railX,
  rowTop,
} from '@/features/racks/domain/rack-elevation.utils';
import { gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const items = [
  rack,
  gearItem('sw', 'rg_switch_24', { rack: 'r', u: 40 }),
  gearItem('h0', 'rg_switch_half_8', { rack: 'r', u: 30, slot: 0 }),
  gearItem('back', 'rg_patch_24', { rack: 'r', u: 20, face: 'rear' }),
  gearItem('pdu', 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 1 }),
];

describe('elevationOf', () => {
  test('the front shows front pieces and counts what is on the rear', () => {
    const el = elevationOf(rack, items, 'front')!;
    assert.deepEqual(el.devices.map((d) => d.item.id).sort(), ['h0', 'sw']);
    assert.equal(el.other, 1);
  });

  test('the rear shows rear pieces only', () => {
    const el = elevationOf(rack, items, 'rear')!;
    assert.deepEqual(
      el.devices.map((d) => d.item.id),
      ['back'],
    );
    assert.equal(el.other, 2);
  });

  test('a half piece is on the left from the front and on the right from the rear', () => {
    const half = items.find((i) => i.id === 'h0')!;
    const front = elevationOf(rack, [rack, half], 'front')!.devices[0];
    assert.deepEqual(front.cols, { x: 0, w: 0.5 });
    const rear = elevationOf(
      rack,
      [rack, { ...half, mount: { ...half.mount!, face: 'rear' } }],
      'rear',
    )!.devices[0];
    assert.deepEqual(rear.cols, { x: 0.5, w: 0.5 });
  });

  test('a vertical strip is drawn on both faces, on the side its slot says as seen from the face', () => {
    assert.equal(elevationOf(rack, items, 'front')!.strips[0].side, 'right');
    assert.equal(elevationOf(rack, items, 'rear')!.strips[0].side, 'left');
  });

  test('free runs of rows are gaps, and a half row is a half width gap', () => {
    const el = elevationOf(rack, items, 'front')!;
    const halfGap = el.gaps.find((g) => g.u === 30)!;
    assert.deepEqual([halfGap.n, halfGap.cols], [1, { x: 0.5, w: 0.5 }]);
    assert.ok(el.gaps.some((g) => g.cols.w === 1 && g.u === 1));
  });

  test('a kind that is not a rack has no elevation', () => {
    assert.equal(elevationOf(items[1], items, 'front'), null);
  });
});

describe('grid', () => {
  test('every row is at least 14 px with a mouse and 22 px on a finger, and U1 is the bottom row', () => {
    for (const cap of [4, 12, 24, 42, 48]) {
      assert.ok(gridOf(cap, false).rowPx >= MIN_ROW_PX);
      assert.ok(gridOf(cap, true).rowPx >= MIN_ROW_COARSE_PX);
    }
    const g = gridOf(42, false);
    assert.ok(rowTop(g, 1) > rowTop(g, 42));
    assert.equal(rowTop(g, 42), g.padTop);
    assert.equal(rowTop(g, 1) + g.rowPx, g.padTop + 42 * g.rowPx);
    assert.equal(rowTop(g, 5, 3), rowTop(g, 7));
    assert.ok(railX(g) + railW(g) < g.width - g.ruler);
  });
});

describe('text fitting', () => {
  test('long names are cut with three dots and short ones are left alone', () => {
    assert.equal(fitText('Dream Machine Pro', 20), 'Dream Machine Pro');
    assert.equal(fitText('Dream Machine Pro', 10), 'Dream M...');
    assert.equal(fitText('abc', 0), '');
  });

  test('chips are counted while they fit', () => {
    const chips = ['410 W', '31 °C', '12%'];
    assert.equal(chipsThatFit(chips, 1000), 3);
    assert.equal(chipsThatFit(chips, 80), 1);
    assert.equal(chipsThatFit(chips, 20), 0);
  });
});
