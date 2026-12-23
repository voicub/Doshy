import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { rackCommands } from '@/features/racks/application/rack-commands.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

describe('rackCommands', () => {
  test('one Open rack row per rack, named by its label or its kind, never for equipment', () => {
    const plan = emptyPlan([
      rackItem('a', 'rk_cab_42u_800x1000', 0, 0, 0, { gear: { label: 'Core rack' } }),
      rackItem('b', 'rk_cab_42u_800x1000'),
      gearItem('g', 'rg_switch_8', { rack: 'a', u: 1 }),
    ]);
    const rows = rackCommands(plan);
    assert.deepEqual(
      rows.map((r) => [r.id, r.label]),
      [
        ['rack:a', 'Open rack Core rack'],
        ['rack:b', 'Open rack Server cabinet 42U 800 x 1000'],
      ],
    );
  });

  test('racks with the same name are told apart by a number', () => {
    const plan = emptyPlan([
      rackItem('a', 'rk_cab_42u_800x1000'),
      rackItem('b', 'rk_cab_42u_800x1000'),
    ]);
    const labels = rackCommands(plan).map((r) => r.label);
    assert.equal(labels[1], `${labels[0]} (2)`);
  });

  test('running a row opens that rack', () => {
    const opened: string[] = [];
    const rows = rackCommands(emptyPlan([rackItem('a'), rackItem('b')]), (id) => opened.push(id));
    rows[1].run();
    assert.deepEqual(opened, ['b']);
  });

  test('a plan without racks lists nothing', () => {
    assert.deepEqual(rackCommands(emptyPlan([])), []);
  });

  describe('rack light rows', () => {
    const lit = (id: string, label: string, entity: string) =>
      rackItem(id, 'rk_cab_42u_800x1000', 0, 0, 0, {
        gear: { label },
        rack: { light: { entity } },
      });

    test('a rack with a light entity gets Rack light on and off, a rack without none', () => {
      const set: [string, boolean][] = [];
      const rows = rackCommands(
        emptyPlan([lit('a', 'Core', 'light.rack_led'), rackItem('b')]),
        () => undefined,
        (entity, on) => set.push([entity, on]),
        false,
      );
      assert.deepEqual(
        rows.map((r) => r.label).filter((l) => l.startsWith('Rack light')),
        ['Rack light on', 'Rack light off'],
      );
      rows.find((r) => r.label === 'Rack light off')?.run();
      rows.find((r) => r.label === 'Rack light on')?.run();
      assert.deepEqual(set, [
        ['light.rack_led', false],
        ['light.rack_led', true],
      ]);
    });

    test('several lit racks are told apart by name', () => {
      const rows = rackCommands(
        emptyPlan([lit('a', 'Core', 'light.a'), lit('b', 'Lab', 'light.b')]),
        () => undefined,
        () => undefined,
        false,
      );
      const labels = rows.map((r) => r.label);
      assert.ok(labels.includes('Rack light on (Core)'));
      assert.ok(labels.includes('Rack light off (Lab)'));
    });

    test('no light rows while a past moment is replayed', () => {
      const rows = rackCommands(
        emptyPlan([lit('a', 'Core', 'light.a')]),
        () => undefined,
        () => undefined,
        true,
      );
      assert.deepEqual(
        rows.map((r) => r.label),
        ['Open rack Core'],
      );
    });
  });
});
