import { describe, expect, it } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { buildCandidates, linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import {
  chipsOf,
  defaultPicks,
  defaultRack,
  doorOffer,
  entitiesOf,
  extrasLeft,
  faceOf,
  keepPicks,
  kindGroups,
  moveKey,
  offerable,
  placeOrder,
  rackChoices,
  rowsOf,
  sizeOf,
  toImportPicks,
  toggleExtra,
  topOrder,
} from '@/features/racks/domain/rack-import-view.utils';
import { state } from '@test/features/twin-sync/twin-house.fixture';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import { REGISTRY, STATES } from './rack-import.fixture';

const RACK = 'rk_cab_42u_800x1000';
const byState = Object.fromEntries(STATES.map((s) => [s.entity_id, s]));
const plan = (): Plan =>
  syncMounts(
    emptyPlan([
      rackItem('r', RACK, 2, 3, 0, { gear: { label: 'Main rack' } }),
      gearItem(
        'keep',
        'rg_server_2u',
        { rack: 'r', u: 20 },
        { entity: 'device_tracker.ubuntu_server' },
      ),
    ]),
  );
const scan = (p = plan()) => buildCandidates(STATES, REGISTRY, linkedEntityIds(p));
const find = (key: string, p = plan()) => scan(p).find((c) => c.key === key)!;

describe('picks', () => {
  it('ticks good and likely guesses, never a weak guess or a device already in a rack', () => {
    const c = scan();
    const picks = defaultPicks(c);
    expect(picks['dev:d_udm'].on).toBe(true);
    expect(picks['dev:d_fan'].on).toBe(false);
    expect(picks['stem:ubuntu_server'].on).toBe(false);
    expect(find('stem:ubuntu_server').alreadyLinked).toBe(true);
  });

  it('lists devices to add first, devices already in a rack last', () => {
    const rows = rowsOf(scan());
    const firstLinked = rows.findIndex((c) => c.alreadyLinked);
    expect(firstLinked).toBeGreaterThan(0);
    expect(rows.slice(firstLinked).every((c) => c.alreadyLinked)).toBe(true);
  });

  it('keeps the owner choices across a new scan and drops extras that are gone', () => {
    const c = scan();
    const udm = find('dev:d_udm');
    const touched = {
      'dev:d_udm': { on: false, extras: ['sensor.gone'] },
      'dev:old': { on: true, extras: [] },
    };
    const next = keepPicks(c, touched);
    expect(next['dev:d_udm']).toEqual({ on: false, extras: [] });
    expect(next['dev:old']).toBeUndefined();
    expect(udm.key in next).toBe(true);
    const linked = keepPicks(c, { 'stem:ubuntu_server': { on: true, extras: [] } });
    expect(linked['stem:ubuntu_server'].on).toBe(false);
  });
});

describe('extra entities', () => {
  const usw = () => find('stem:usw_24_poe');

  it('offers the unlinked entities of the device that no piece links yet', () => {
    const c = usw();
    expect(c.unlinked.length).toBeGreaterThan(12);
    expect(offerable(c, new Set([c.unlinked[0]]))).toHaveLength(c.unlinked.length - 1);
  });

  it('takes at most 12 entities in all, the guessed ones included', () => {
    const c = usw();
    let pick = { on: true, extras: [] as string[] };
    for (const id of c.unlinked) pick = toggleExtra(c, pick, id, true);
    expect(pick.extras).toHaveLength(12 - c.extras.length);
    expect(extrasLeft(c, pick)).toBe(0);
    expect(entitiesOf(c, pick)).toHaveLength(12);
    const again = toggleExtra(c, pick, c.unlinked[c.unlinked.length - 1], true);
    expect(again).toBe(pick);
    const fewer = toggleExtra(c, pick, pick.extras[0], false);
    expect(extrasLeft(c, fewer)).toBe(1);
  });

  it('only takes an entity the device offered, and never twice', () => {
    const c = usw();
    const pick = { on: true, extras: [] as string[] };
    expect(toggleExtra(c, pick, 'sensor.somebody_else', true).extras).toEqual([]);
    const once = toggleExtra(c, pick, c.unlinked[0], true);
    expect(toggleExtra(c, once, c.unlinked[0], true).extras).toEqual([c.unlinked[0]]);
  });

  it('labels the chips with what each entity measures, the main one first', () => {
    const c = usw();
    const chips = chipsOf(c, undefined, byState);
    expect(chips[0]).toMatchObject({
      id: 'device_tracker.usw_24_poe',
      primary: true,
      role: 'Status',
    });
    expect(chips.map((x) => x.role)).toContain('Power');
    expect(chips.map((x) => x.role)).toContain('Temperature');
  });
});

describe('kind, size and face', () => {
  it('another kind brings its own height and width, and the guess keeps its own', () => {
    const c = find('dev:d_udm');
    expect(sizeOf(c, undefined)).toEqual({ u: 1, width: '19' });
    expect(sizeOf(c, { on: true, kind: 'rg_server_3u', extras: [] })).toEqual({
      u: 3,
      width: '19',
    });
  });

  it('puts a vertical strip at the rear and an ordinary piece at the front', () => {
    const c = find('dev:d_udm');
    expect(faceOf(c, undefined)).toBeUndefined();
    expect(faceOf(c, { on: true, kind: 'rg_pdu_0u_12', extras: [] })).toBe('rear');
  });

  it('lists every equipment kind of the catalog by what it is, with its height', () => {
    const groups = kindGroups();
    const all = groups.flatMap((g) => g.options);
    expect(all.find((o) => o.kind === 'rg_server_2u')?.label).toContain('2U');
    expect(all.find((o) => o.kind === 'rg_pdu_0u_12')?.label).toContain('0U');
    expect(new Set(all.map((o) => o.kind)).size).toBe(all.length);
  });

  it('hands planImport the ticked devices with the chosen kind and at most 12 entities', () => {
    const c = scan();
    const picks = {
      ...defaultPicks(c),
      'dev:d_udm': { on: true, kind: 'rg_server_1u', extras: [] },
    };
    const out = toImportPicks(c, picks);
    expect(out.find((p) => p.key === 'dev:d_udm')).toMatchObject({
      kind: 'rg_server_1u',
      u: 1,
      width: '19',
    });
    expect(out.find((p) => p.key === 'dev:d_fan')).toBeUndefined();
    expect(out.find((p) => p.key === 'stem:ubuntu_server')).toBeUndefined();
    expect(out.every((p) => (p.entities?.length ?? 0) <= 12)).toBe(true);
  });
});

describe('order', () => {
  it('puts the router and switches first and the UPS last, whatever the scan order', () => {
    const c = scan();
    const order = topOrder(c, defaultPicks(c));
    expect(order.indexOf('dev:d_udm')).toBeLessThan(order.indexOf('stem:usw_24_poe'));
    expect(order.indexOf('stem:usw_24_poe')).toBeLessThan(order.indexOf('stem:ups'));
    expect(order).not.toContain('stem:ubuntu_server');
  });

  it('follows the owner list, leaves unticked devices out and puts new ones last', () => {
    const c = scan();
    const picks = defaultPicks(c);
    const manual = ['stem:ups', 'dev:d_udm'];
    const order = placeOrder(c, picks, 'order', manual);
    expect(order.slice(0, 2)).toEqual(manual);
    expect(order).not.toContain('dev:d_fan');
    expect(placeOrder(c, picks, 'top', manual)).toEqual(placeOrder(c, picks, 'top', []));
    const off = placeOrder(c, { ...picks, 'stem:ups': { on: false, extras: [] } }, 'order', manual);
    expect(off[0]).toBe('dev:d_udm');
  });

  it('moves one row up or down and stays at the ends', () => {
    expect(moveKey(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveKey(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveKey(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveKey(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moveKey(['a'], 'x', 1)).toEqual(['a']);
  });
});

describe('racks and the door contact', () => {
  it('shows each rack with its free rows and starts on the roomiest', () => {
    const p = syncMounts(
      emptyPlan([
        rackItem('a', RACK, 2, 3, 0, { gear: { label: 'Busy' } }),
        gearItem('s', 'rg_server_4u', { rack: 'a', u: 1 }),
        rackItem('b', RACK, 5, 3, 0, { gear: { label: 'Quiet' } }),
      ]),
    );
    const choices = rackChoices(p);
    expect(choices).toEqual([
      { id: 'a', name: 'Busy', free: 38, cap: 42 },
      { id: 'b', name: 'Quiet', free: 42, cap: 42 },
    ]);
    expect(defaultRack(choices)).toBe('b');
    expect(defaultRack(choices, 'a')).toBe('a');
    expect(defaultRack(choices, 'gone')).toBe('b');
    expect(defaultRack([])).toBeUndefined();
  });

  const doors = {
    'binary_sensor.rack_door': state('binary_sensor.rack_door', 'off', {
      device_class: 'door',
      friendly_name: 'Rack door',
    }),
    'binary_sensor.front_door': state('binary_sensor.front_door', 'off', {
      device_class: 'door',
      friendly_name: 'Front door',
    }),
  };

  it('offers the contact named like a rack door and never the front door', () => {
    expect(doorOffer(plan(), 'r', doors, undefined)).toEqual({
      entity: 'binary_sensor.rack_door',
      name: 'Rack door',
    });
    expect(
      doorOffer(
        plan(),
        'r',
        { 'binary_sensor.front_door': doors['binary_sensor.front_door'] },
        undefined,
      ),
    ).toBeNull();
  });

  it('offers nothing when the rack has a door, the sensor is taken, or there is no such rack', () => {
    const withDoor = syncMounts(
      emptyPlan([rackItem('r', RACK, 2, 3, 0, { rack: { door: 'binary_sensor.other' } })]),
    );
    expect(doorOffer(withDoor, 'r', doors, undefined)).toBeNull();
    const taken = syncMounts(
      emptyPlan([
        rackItem('r', RACK, 2, 3),
        rackItem('s', RACK, 5, 3, 0, { rack: { door: 'binary_sensor.rack_door' } }),
      ]),
    );
    expect(doorOffer(taken, 'r', doors, undefined)).toBeNull();
    expect(doorOffer(plan(), 'nope', doors, undefined)).toBeNull();
  });
});
