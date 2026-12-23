import { describe, expect, it } from 'vitest';
import {
  checkFit,
  compactMoves,
  firstFree,
  freeGaps,
  usedRows,
} from '@/features/racks/domain/rack-fit.utils';
import { gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const mini = rackItem('m', 'rk_mini_6u');

describe('checkFit', () => {
  it('accepts a free place and refuses outside the rack', () => {
    expect(checkFit(rack, [rack], 'rg_server_2u', { rack: 'r', u: 1 }).ok).toBe(true);
    expect(checkFit(rack, [rack], 'rg_server_2u', { rack: 'r', u: 41 }).ok).toBe(true);
    expect(checkFit(rack, [rack], 'rg_server_2u', { rack: 'r', u: 42 })).toMatchObject({
      ok: false,
      why: 'range',
    });
    expect(checkFit(rack, [rack], 'rg_server_1u', { rack: 'r', u: 0 })).toMatchObject({
      ok: false,
      why: 'range',
    });
    expect(checkFit(rack, [rack], 'rg_server_1u', { rack: 'r', u: 1.5 })).toMatchObject({
      ok: false,
      why: 'range',
    });
  });

  it('refuses an overlap in U space and names what is in the way', () => {
    const a = gearItem('a', 'rg_server_2u', { rack: 'r', u: 10 });
    const items = [rack, a];
    expect(checkFit(rack, items, 'rg_server_1u', { rack: 'r', u: 11 })).toMatchObject({
      ok: false,
      why: 'overlap',
      with: 'a',
    });
    expect(checkFit(rack, items, 'rg_server_1u', { rack: 'r', u: 12 }).ok).toBe(true);
    expect(checkFit(rack, items, 'rg_server_1u', { rack: 'r', u: 9 }).ok).toBe(true);
    expect(checkFit(rack, items, 'rg_server_2u', { rack: 'r', u: 9 }).ok).toBe(false);
  });

  it('lets a piece move onto its own place (skip)', () => {
    const a = gearItem('a', 'rg_server_2u', { rack: 'r', u: 10 });
    expect(checkFit(rack, [rack, a], 'rg_server_2u', { rack: 'r', u: 11 }, 'a').ok).toBe(true);
    expect(checkFit(rack, [rack, a], 'rg_server_2u', { rack: 'r', u: 11 }).ok).toBe(false);
  });

  it('puts two half width pieces side by side but not on a full one', () => {
    const l = gearItem('l', 'rg_switch_half_8', { rack: 'r', u: 5, slot: 0 });
    expect(checkFit(rack, [rack, l], 'rg_switch_half_8', { rack: 'r', u: 5, slot: 1 }).ok).toBe(
      true,
    );
    expect(checkFit(rack, [rack, l], 'rg_switch_half_8', { rack: 'r', u: 5, slot: 0 }).ok).toBe(
      false,
    );
    expect(checkFit(rack, [rack, l], 'rg_switch_24', { rack: 'r', u: 5 }).ok).toBe(false);
  });

  it('refuses a 19 inch piece in a 10 inch rack and a half in a mini rack, but takes a 10 inch one', () => {
    expect(checkFit(mini, [mini], 'rg_switch_24', { rack: 'm', u: 1 })).toMatchObject({
      ok: false,
      why: 'width',
    });
    expect(checkFit(mini, [mini], 'rg_switch_half_8', { rack: 'm', u: 1 })).toMatchObject({
      ok: false,
      why: 'width',
    });
    expect(checkFit(mini, [mini], 'rg_switch_10_8', { rack: 'm', u: 1 }).ok).toBe(true);
    expect(checkFit(rack, [rack], 'rg_switch_10_8', { rack: 'r', u: 1 }).ok).toBe(true);
  });

  it('refuses a deep server in a shallow rack', () => {
    const shallow = rackItem('s', 'rk_cab_42u_600x1000');
    const small = rackItem('t', 'rk_open2_12u');
    expect(checkFit(shallow, [shallow], 'rg_server_1u', { rack: 's', u: 1 }).ok).toBe(true);
    expect(checkFit(small, [small], 'rg_server_1u', { rack: 't', u: 1 })).toMatchObject({
      ok: false,
      why: 'depth',
    });
  });

  it('lets one vertical PDU stand on each side and no more', () => {
    const p = gearItem('p', 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 0 });
    expect(checkFit(rack, [rack, p], 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 1 }).ok).toBe(true);
    expect(checkFit(rack, [rack, p], 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 0 })).toMatchObject({
      ok: false,
      why: 'side',
    });
    expect(checkFit(rack, [rack, p], 'rg_pdu_0u_12', { rack: 'r', u: 3, slot: 1 })).toMatchObject({
      ok: false,
      why: 'range',
    });
    // a vertical strip takes no rows
    expect(checkFit(rack, [rack, p], 'rg_server_1u', { rack: 'r', u: 1 }).ok).toBe(true);
  });

  it('shares a row between the front and the rear only when both fit in the depth', () => {
    const front = gearItem('f', 'rg_switch_24', { rack: 'r', u: 7 }); // 0.25 m deep
    expect(checkFit(rack, [rack, front], 'rg_patch_24', { rack: 'r', u: 7, face: 'rear' }).ok).toBe(
      true,
    );
    const deep = gearItem('d', 'rg_server_1u', { rack: 'r', u: 9 });
    expect(checkFit(rack, [rack, deep], 'rg_server_1u', { rack: 'r', u: 9, face: 'rear' }).ok).toBe(
      false,
    );
  });
});

describe('free places', () => {
  it('finds the first free row from the top or the bottom, and stacks a tall piece', () => {
    const items = [rack, gearItem('a', 'rg_server_2u', { rack: 'r', u: 41 })];
    expect(firstFree(rack, items, 'rg_server_1u', { fromTop: true })).toEqual({ u: 40 });
    expect(firstFree(rack, items, 'rg_server_1u')).toEqual({ u: 1 });
    expect(firstFree(rack, items, 'rg_server_4u', { fromTop: true })).toEqual({ u: 37 });
  });

  it('gives the left half first and answers null in a full rack', () => {
    expect(firstFree(rack, [rack], 'rg_switch_half_8')).toEqual({ u: 1, slot: 0 });
    const fill = Array.from({ length: 42 }, (_, i) =>
      gearItem(`g${i}`, 'rg_blank_1u', { rack: 'r', u: i + 1 }),
    );
    expect(firstFree(rack, [rack, ...fill], 'rg_blank_1u')).toBeNull();
    expect(usedRows(rack, [rack, ...fill])).toEqual({ used: 42, free: 0, cap: 42 });
  });

  it('lists the free runs: one big gap in an empty rack, halves apart from full rows', () => {
    expect(freeGaps(rack, [rack])).toEqual([{ u: 1, n: 42, mask: 3 }]);
    const items = [
      rack,
      gearItem('a', 'rg_server_2u', { rack: 'r', u: 3 }),
      gearItem('h', 'rg_switch_half_8', { rack: 'r', u: 6, slot: 0 }),
    ];
    expect(freeGaps(rack, items)).toEqual([
      { u: 1, n: 2, mask: 3 },
      { u: 5, n: 1, mask: 3 },
      { u: 6, n: 1, mask: 2 },
      { u: 7, n: 36, mask: 3 },
    ]);
  });

  it('closes gaps keeping the order and the blocks of pieces that share rows', () => {
    const items = [
      rack,
      gearItem('a', 'rg_server_1u', { rack: 'r', u: 4 }),
      gearItem('b', 'rg_server_2u', { rack: 'r', u: 10 }),
      gearItem('c', 'rg_switch_half_8', { rack: 'r', u: 20, slot: 0 }),
      gearItem('d', 'rg_switch_half_8', { rack: 'r', u: 20, slot: 1 }),
    ];
    const down = compactMoves(rack, items, 'front', 'down');
    expect(Object.fromEntries(down)).toEqual({ a: 1, b: 2, c: 4, d: 4 });
    const up = compactMoves(rack, items, 'front', 'up');
    expect(up.get('c')).toBe(42);
    expect(up.get('b')).toBe(40);
    expect(up.get('a')).toBe(39);
  });
});
