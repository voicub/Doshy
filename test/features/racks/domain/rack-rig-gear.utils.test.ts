import { describe, expect, it } from 'vitest';
import { mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { rigGearOf, rigGearSig, rigSigOf } from '@/features/racks/domain/rack-rig-gear.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const a = gearItem('a', 'rg_server_2u', { rack: 'r', u: 10 }, { entity: 'binary_sensor.a' });
const b = gearItem('b', 'rg_switch_24', { rack: 'r', u: 3 }, { entities: ['sensor.b_power'] });
const pdu = gearItem('p', 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 1 });
const other = gearItem('o', 'rg_server_1u', { rack: 'elsewhere', u: 1 });

describe('rigGearOf', () => {
  it('lists the pieces of one rack lowest row first, 0U last, in the order mountedIn uses', () => {
    const items = [rack, a, pdu, other, b];
    expect(rigGearOf(items, 'r').map((g) => g.id)).toEqual(['b', 'a', 'p']);
    expect(rigGearOf(items, 'r').map((g) => g.id)).toEqual(
      mountedIn(emptyPlan(items), 'r').map((i) => i.id),
    );
  });

  it('carries the links and nothing else of the item', () => {
    const [first] = rigGearOf([rack, b], 'r');
    expect(first).toEqual({
      id: 'b',
      kind: 'rg_switch_24',
      mount: { rack: 'r', u: 3 },
      entities: ['sensor.b_power'],
    });
  });
});

describe('rigSigOf', () => {
  it('is the signature of the list and does not change when something else in the plan does', () => {
    const items = [rack, a, b];
    expect(rigSigOf(items, 'r')).toBe(rigGearSig(rigGearOf(items, 'r')));
    const moved = [{ ...rack, x: 9 }, a, b, other];
    expect(rigSigOf(moved, 'r')).toBe(rigSigOf(items, 'r'));
  });

  it('changes when a piece moves, is swapped or is relinked', () => {
    const base = rigSigOf([rack, a], 'r');
    expect(rigSigOf([rack, { ...a, mount: { rack: 'r', u: 11 } }], 'r')).not.toBe(base);
    expect(rigSigOf([rack, { ...a, kind: 'rg_server_1u' }], 'r')).not.toBe(base);
    expect(rigSigOf([rack, { ...a, entity: 'binary_sensor.z' }], 'r')).not.toBe(base);
    expect(rigSigOf([rack, { ...a, mount: { rack: 'r', u: 10, face: 'rear' } }], 'r')).not.toBe(
      base,
    );
  });

  it('answers the same string for the same array without recomputing', () => {
    const items = [rack, a];
    expect(rigSigOf(items, 'r')).toBe(rigSigOf(items, 'r'));
  });
});
