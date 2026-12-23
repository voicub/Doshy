import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import {
  clampU,
  dragRow,
  dragTarget,
  rowAtY,
  slotAtX,
} from '@/features/racks/application/rack-drag.utils';
import { gridOf, railW, railX, rowTop } from '@/features/racks/domain/rack-elevation.utils';
import { gearDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

const grid = gridOf(42, false);
const rack = rackItem('r1');
const mid = rowTop(grid, 20) + grid.rowPx / 2;

describe('rows and pixels', () => {
  test('rowAtY gives the row whose band holds the height, counted from the bottom', () => {
    assert.equal(rowAtY(grid, rowTop(grid, 10) + 3), 10);
    assert.equal(rowAtY(grid, rowTop(grid, 1) + grid.rowPx - 1), 1);
  });

  test('a drag moves whole rows, up on screen is a higher U, and a small move stays put', () => {
    assert.equal(dragRow(grid, 5, mid, mid - grid.rowPx, 1), 6);
    assert.equal(dragRow(grid, 5, mid, mid + 2 * grid.rowPx, 1), 3);
    assert.equal(dragRow(grid, 5, mid, mid - grid.rowPx * 0.4, 1), 5);
  });

  test('a piece stays inside the rack: the top row of a 2U piece is cap minus one', () => {
    assert.equal(clampU(99, 42, 2), 41);
    assert.equal(clampU(-5, 42, 1), 1);
    assert.equal(dragRow(grid, 40, mid, mid - 10 * grid.rowPx, 2), 41);
  });

  test('a half row is the left slot from the front and the right slot from the rear', () => {
    const left = railX(grid) + 5;
    const right = railX(grid) + railW(grid) - 5;
    assert.equal(slotAtX(grid, left, 'front'), 0);
    assert.equal(slotAtX(grid, right, 'front'), 1);
    assert.equal(slotAtX(grid, left, 'rear'), 1);
    assert.equal(slotAtX(grid, right, 'rear'), 0);
  });
});

describe('dragTarget', () => {
  const items = [
    rackItem('r1'),
    gearItem('block', 'rg_server_3u', { rack: 'r1', u: 10 }),
    gearItem('sw', 'rg_switch_8', { rack: 'r1', u: 20 }),
  ];
  const sw = items[2];
  const gear = gearDefOf('rg_switch_8')!.gear;
  const at = (u: number) => rowTop(grid, u) + grid.rowPx / 2;
  const drop = (u: number) =>
    dragTarget({
      rack,
      items,
      item: sw,
      gear,
      grid,
      startY: at(20),
      y: at(u),
      x: railX(grid) + 10,
    });

  test('a free row is used as it is', () => {
    const t = drop(25);
    assert.deepEqual([t?.mount.u, t?.fit.ok, t?.snapped, t?.moved], [25, true, false, true]);
  });

  test('a press that does not move is not a move', () => {
    const t = drop(20);
    assert.deepEqual([t?.mount.u, t?.moved], [20, false]);
  });

  test('a taken row snaps to the free row next to it', () => {
    // the 3U block holds rows 10 to 12: row 13 is free, so a drop on 12 lands there
    const t = drop(12);
    assert.equal(t?.fit.ok, true);
    assert.equal(t?.snapped, true);
    assert.equal(t?.mount.u, 13);
  });

  test('in the middle of a block nothing is near enough: the exact row is refused with the reason', () => {
    const t = drop(11);
    assert.equal(t?.fit.ok, false);
    assert.equal(t?.snapped, false);
    assert.equal(t?.mount.u, 11);
    assert.equal(t?.fit.ok === false && t.fit.why, 'overlap');
  });

  test('a piece that is not mounted has no target', () => {
    const loose = { ...sw, mount: undefined };
    assert.equal(dragTarget({ rack, items, item: loose, gear, grid, startY: 0, y: 0, x: 0 }), null);
  });

  test('a vertical strip changes side with the pointer, never row', () => {
    const pdu = gearItem('pdu', 'rg_pdu_0u_12', { rack: 'r1', u: 0, slot: 0 });
    const g = gearDefOf('rg_pdu_0u_12')!.gear;
    const all = [...emptyPlan(items).items, pdu];
    const t = dragTarget({
      rack,
      items: all,
      item: pdu,
      gear: g,
      grid,
      startY: 0,
      y: 400,
      x: railX(grid) + railW(grid) - 4,
    });
    assert.deepEqual([t?.mount.u, t?.mount.slot, t?.fit.ok, t?.moved], [0, 1, true, true]);
  });
});
