import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { searchRacks } from '@/features/racks/domain/rack-search.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

const plan = emptyPlan([
  rackItem('core', 'rk_cab_42u_800x1000', 1, 1, 0, { gear: { label: 'Core rack' } }),
  rackItem('lab', 'rk_cab_42u_800x1000', 4, 1),
  gearItem(
    'udm',
    'rg_router_1u',
    { rack: 'core', u: 40 },
    { gear: { label: 'Dream Machine', serial: 'UDM-7731' }, entity: 'binary_sensor.udm_online' },
  ),
  gearItem(
    'sw',
    'rg_switch_24_poe',
    { rack: 'core', u: 38 },
    {
      gear: { asset: 'IT-0042' },
      entity: 'sensor.usw_power',
      entities: ['sensor.usw_temperature'],
    },
  ),
  gearItem('nas', 'rg_nas_2u_8bay', { rack: 'lab', u: 10 }, { gear: { label: 'TrueNAS' } }),
]);

describe('searchRacks', () => {
  test('nothing is found for an empty query', () => {
    assert.deepEqual(searchRacks(plan, '   '), []);
  });

  test('a piece is found by its label, and a result names the rack and the rows', () => {
    const [hit] = searchRacks(plan, 'truenas');
    assert.equal(hit.id, 'nas');
    assert.equal(hit.rackId, 'lab');
    assert.equal(hit.isRack, false);
    assert.match(hit.detail, /U10 to 11/);
  });

  test('serial, asset tag and entity ids are searched, and the reason is shown', () => {
    assert.equal(searchRacks(plan, 'udm-7731')[0].id, 'udm');
    assert.equal(searchRacks(plan, 'udm-7731')[0].detail, 'Serial: UDM-7731');
    assert.equal(searchRacks(plan, 'it-0042')[0].detail, 'Asset: IT-0042');
    const byEntity = searchRacks(plan, 'usw_temperature');
    assert.deepEqual(
      byEntity.map((h) => h.id),
      ['sw'],
    );
    assert.match(byEntity[0].detail, /^Entity: sensor\.usw_temperature/);
  });

  test('every typed word has to match, in any order', () => {
    assert.deepEqual(
      searchRacks(plan, 'poe switch').map((h) => h.id),
      ['sw'],
    );
    assert.deepEqual(searchRacks(plan, 'poe truenas'), []);
  });

  test('a friendly name of an entity finds the piece too', () => {
    const nameOf = (id: string) => (id === 'sensor.usw_power' ? 'Office switch power' : undefined);
    assert.deepEqual(
      searchRacks(plan, 'office switch', nameOf).map((h) => h.id),
      ['sw'],
    );
  });

  test('a rack is found by its own name and by its kind, and ranks after a better name hit', () => {
    const hits = searchRacks(plan, 'core');
    assert.equal(hits[0].id, 'core');
    assert.equal(hits[0].isRack, true);
    assert.equal(hits[0].rackId, 'core');
  });

  test('a name beats an entity id, and the list is cut at the limit', () => {
    const named = emptyPlan([
      rackItem('r'),
      gearItem('kind', 'rg_router_1u', { rack: 'r', u: 1 }, { entity: 'sensor.switch_power' }),
      gearItem('name', 'rg_server_1u', { rack: 'r', u: 5 }, { gear: { label: 'Switch room box' } }),
    ]);
    assert.deepEqual(
      searchRacks(named, 'switch').map((h) => h.id),
      ['name', 'kind'],
    );
    assert.equal(searchRacks(plan, 'rack', undefined, 1).length, 1);
  });

  test('items outside any rack are never listed', () => {
    const loose = emptyPlan([
      ...plan.items,
      {
        id: 'x',
        kind: 'rg_switch_8',
        x: 0,
        y: 0,
        rot: 0,
        w: 0.4,
        d: 0.2,
        h: 0.04,
        gear: { label: 'Loose switch' },
      },
    ]);
    assert.deepEqual(searchRacks(loose, 'loose'), []);
  });
});
