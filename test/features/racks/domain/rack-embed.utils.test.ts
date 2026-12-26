import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { rackIdByName } from '@/features/racks/domain/rack-embed.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

describe('rackIdByName', () => {
  const plan = emptyPlan([
    rackItem('a', 'rk_cab_42u_800x1000', 0, 0, 0, { gear: { label: 'Core rack' } }),
    gearItem('g', 'rg_switch_8', { rack: 'a', u: 1 }),
    rackItem('b', 'rk_cab_42u_800x1000', 0, 0, 0, { gear: { label: 'Wall Rack' } }),
    rackItem('c', 'rk_cab_42u_800x1000', 0, 0, 0, { gear: { label: 'Wall Rack' } }),
  ]);

  test('finds a rack by the name the panel shows, ignoring case and outer spaces', () => {
    assert.equal(rackIdByName(plan, 'wall rack'), 'b');
    assert.equal(rackIdByName(plan, '  CORE RACK '), 'a');
  });

  test('the second rack of a name is told apart by its number', () => {
    assert.equal(rackIdByName(plan, 'Wall Rack (2)'), 'c');
  });

  test('an empty or unknown name is the first rack of the plan, never equipment', () => {
    assert.equal(rackIdByName(plan, ''), 'a');
    assert.equal(rackIdByName(plan, 'nope'), 'a');
  });

  test('a plan without racks has none', () => {
    assert.equal(rackIdByName(emptyPlan([]), 'rack'), null);
  });
});
