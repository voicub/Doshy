import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { freeGaps } from '@/features/racks/domain/rack-fit.utils';
import { judge, pickerGroups, ROLE_GROUPS } from '@/features/racks/domain/rack-picker.utils';
import { gearItem, rackItem } from './rack-core.fixture';

import { CATALOG } from '@/features/catalog/domain/catalog.utils';
const MINI = Object.keys(CATALOG).find((k) => CATALOG[k].rack?.width === '10') ?? '';
const rack = rackItem('r');
// rows 1..10 and 12..41 are taken by 1U blanks except one 1U gap at 11 and the top rows free
const full = (rows: number[]) =>
  rows.map((u) => gearItem(`g${u}`, 'rg_blank_1u', { rack: 'r', u }));
const oneGap = [
  rack,
  ...full(Array.from({ length: 10 }, (_, k) => k + 1)),
  ...full(Array.from({ length: 28 }, (_, k) => k + 12)),
];

describe('pickerGroups for a gap', () => {
  const gap = freeGaps(rack, oneGap, 'front').find((g) => g.u === 11)!;

  test('the gap is a single free row', () => {
    assert.equal(gap.n, 1);
  });

  test('only what fits the gap is listed, each with where it goes', () => {
    const { groups } = pickerGroups(rack, oneGap, { face: 'front', gap, fitsOnly: true });
    const rows = groups.flatMap((g) => g.rows);
    assert.ok(rows.length > 0);
    assert.ok(rows.every((r) => r.fits && r.at?.u === 11));
    assert.ok(rows.every((r) => r.def.gear.u <= 1));
    assert.ok(rows.some((r) => r.kind === 'rg_switch_24'));
    assert.ok(!rows.some((r) => r.kind === 'rg_server_2u'));
  });

  test('without the filter a kind that is too tall stays and says why', () => {
    const { groups } = pickerGroups(rack, oneGap, { face: 'front', gap, fitsOnly: false });
    const tall = groups.flatMap((g) => g.rows).find((r) => r.kind === 'rg_server_2u');
    assert.equal(tall?.fits, false);
    assert.equal(tall?.why, 'Needs 2U, this gap is 1U.');
  });

  test('words narrow the list through the catalog search', () => {
    const { groups } = pickerGroups(rack, oneGap, {
      face: 'front',
      gap,
      query: 'patch panel',
      fitsOnly: true,
    });
    assert.deepEqual(
      groups.map((g) => g.role),
      ['patch'],
    );
  });

  test('groups come in the order of ROLE_GROUPS and none is empty', () => {
    const { groups } = pickerGroups(rack, [rack], { face: 'front', fitsOnly: false });
    const order = ROLE_GROUPS.map((g) => g.role);
    const idx = groups.map((g) => order.indexOf(g.role));
    assert.deepEqual(
      idx,
      [...idx].sort((a, b) => a - b),
    );
    assert.ok(groups.every((g) => g.rows.length > 0));
  });
});

describe('judge', () => {
  test('on an empty rack a 2U server goes to the lowest free row', () => {
    const v = judge(rack, [rack], 'rg_server_2u', 'front', null);
    assert.deepEqual([v.fits, v.at?.u], [true, 1]);
  });

  test('a half width piece in a half gap takes the free half', () => {
    const half = gearItem('h', 'rg_switch_half_8', { rack: 'r', u: 1, slot: 0 });
    const gap = freeGaps(rack, [rack, half], 'front').find((g) => g.u === 1 && g.mask !== 3)!;
    const v = judge(rack, [rack, half], 'rg_switch_half_8', 'front', gap);
    assert.deepEqual([v.fits, v.at?.u, v.at?.slot], [true, 1, 1]);
  });

  test('a full rack says there is no free room', () => {
    const all = [rack, ...full(Array.from({ length: 42 }, (_, k) => k + 1))];
    const v = judge(rack, all, 'rg_switch_24', 'front', null);
    assert.deepEqual([v.fits, v.why], [false, 'There is no free room for it.']);
  });

  test('a 19 inch piece in a 10 inch rack says it is too wide', () => {
    const mini = rackItem('m', MINI);
    const v = judge(mini, [mini], 'rg_switch_24', 'front', null);
    assert.equal(v.fits, false);
    assert.equal(v.why, 'This piece is wider than the rack.');
  });
});
