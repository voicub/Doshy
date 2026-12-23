import { describe, expect, it } from 'vitest';
import {
  BTU_PER_WATT,
  rackStats,
  upsRuntimeMin,
  type DefOf,
  type RackDef,
} from '@/features/racks/domain/rack-stats.utils';
import type { RackSpec } from '@/features/racks/domain/rack.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const RACK: RackSpec = {
  u: 12,
  width: '19',
  frame: 'cabinet',
  base: 0.1,
  top: 0.05,
  depth: 0.7,
  front: 0.4,
  maxKg: 100,
};

const DEFS: Record<string, RackDef> = {
  rack: { rack: RACK },
  srv: { gear: { role: 'server', u: 2, width: '19', watts: 150, kg: 12 } },
  sw: { gear: { role: 'switch', u: 1, width: '19', watts: 20, poe: 200, kg: 4 } },
  half: { gear: { role: 'server', u: 1, width: 'half', watts: 15 } },
  bare: { gear: { role: 'unknown', u: 1, width: 'half' } },
  pdu: { gear: { role: 'pdu', u: 0, width: '19' } },
  ups: { gear: { role: 'ups', u: 2, width: '19', watts: 1000, wh: 600 } },
};
const defOf: DefOf = (kind) => DEFS[kind];

const item = (id: string, kind: string, over: Partial<Item> = {}): Item => ({
  id,
  kind,
  x: 0,
  y: 0,
  rot: 0,
  w: 0.5,
  d: 0.5,
  h: 0.1,
  ...over,
});
const mount = (u: number, slot?: 0 | 1) => ({
  rack: 'r1',
  u,
  ...(slot !== undefined ? { slot } : {}),
});
const states = (...list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

describe('rackStats', () => {
  const plan = {
    items: [
      item('r1', 'rack'),
      item('srv', 'srv', { mount: mount(1), entities: ['sensor.srv_power', 'sensor.srv_temp'] }),
      item('sw', 'sw', {
        mount: mount(3),
        entities: ['sensor.sw_temp', 'sensor.sw_poe_poe_power'],
      }),
      item('h1', 'half', { mount: mount(4, 0), entities: ['sensor.h1_power'] }),
      item('h2', 'bare', { mount: mount(4, 1) }),
      item('pdu', 'pdu', { mount: mount(0), entities: ['sensor.pdu_power'] }),
      item('other', 'srv', { mount: { rack: 'r2', u: 1 } }),
    ],
  };
  const live = states(
    st('sensor.srv_power', '90', { unit_of_measurement: 'W' }),
    st('sensor.srv_temp', '104', { unit_of_measurement: '°F' }),
    st('sensor.sw_temp', '36', { unit_of_measurement: '°C' }),
    st('sensor.sw_poe_poe_power', '55', { unit_of_measurement: 'W' }),
    st('sensor.h1_power', 'unavailable', { unit_of_measurement: 'W' }),
    st('sensor.pdu_power', '0.3', { unit_of_measurement: 'kW' }),
  );
  const stats = rackStats(plan, 'r1', live, defOf);

  it('counts used U once for half width neighbours and leaves 0U out', () => {
    expect(stats.capacity).toBe(12);
    expect(stats.usedU).toBe(4);
    expect(stats.freeU).toBe(8);
    expect(stats.devices).toBe(5);
  });

  it('sums what is measured and falls back to declared watts for the rest', () => {
    expect(stats.power).toEqual({ watts: 125, measured: 1, estimated: 2, unknown: 1 });
    expect(stats.feedW).toBe(300);
    expect(stats.btuh).toBe(Math.round(125 * BTU_PER_WATT));
  });

  it('finds the hottest reading in Celsius', () => {
    expect(stats.maxTempC).toBe(40);
    expect(stats.hottest).toBe('sensor.srv_temp');
  });

  it('compares the PoE watts in use with the switches budget', () => {
    expect(stats.poeUsedW).toBe(55);
    expect(stats.poeBudgetW).toBe(200);
  });

  it('adds declared weight against the rack rating', () => {
    expect(stats).toMatchObject({ kg: 16, maxKg: 100, kgPct: 16 });
  });

  it('survives missing states and an unknown rack', () => {
    const none = rackStats(plan, 'r1', {}, defOf);
    expect(none.power).toEqual({ watts: 185, measured: 0, estimated: 3, unknown: 1 });
    expect(none.maxTempC).toBeUndefined();
    expect(none.poeUsedW).toBeUndefined();
    const gone = rackStats(plan, 'nope', live, defOf);
    expect(gone).toMatchObject({ capacity: 0, usedU: 0, devices: 0 });
    expect(gone.power.watts).toBe(0);
  });

  it('is not thrown off by a NaN reading', () => {
    const s = rackStats(
      plan,
      'r1',
      states(st('sensor.srv_power', 'NaN', { unit_of_measurement: 'W' })),
      defOf,
    );
    expect(s.power.measured).toBe(0);
    expect(Number.isFinite(s.power.watts)).toBe(true);
  });
});

describe('UPS', () => {
  const ups = (entities: string[]) => ({
    items: [item('r1', 'rack'), item('u', 'ups', { mount: mount(5), entities })],
  });

  it('estimates the runtime from the declared energy, the charge left and the load', () => {
    const s = rackStats(
      ups(['sensor.u_charge', 'sensor.u_load']),
      'r1',
      states(
        st('sensor.u_charge', '50', { unit_of_measurement: '%' }),
        st('sensor.u_load', '40', { unit_of_measurement: '%' }),
      ),
      defOf,
    );
    expect(s.ups).toEqual([
      { id: 'u', batteryPct: 50, loadPct: 40, loadW: 400, runtimeMin: 40.5, source: 'estimate' },
    ]);
  });

  it('prefers a linked runtime sensor, in seconds', () => {
    const s = rackStats(
      ups(['sensor.u_runtime']),
      'r1',
      states(st('sensor.u_runtime', '1200', { unit_of_measurement: 's' })),
      defOf,
    );
    expect(s.ups[0]).toMatchObject({ runtimeMin: 20, source: 'sensor' });
  });

  it('derives the load percent from the rack draw when no load sensor is linked', () => {
    const plan = {
      items: [
        item('r1', 'rack'),
        item('u', 'ups', { mount: mount(5) }),
        item('srv', 'srv', { mount: mount(1) }),
      ],
    };
    const s = rackStats(plan, 'r1', {}, defOf);
    expect(s.ups[0]).toMatchObject({ loadW: 150, loadPct: 15, source: 'estimate' });
  });

  it('reports nothing it cannot know', () => {
    expect(rackStats(ups([]), 'r1', {}, defOf).ups).toEqual([{ id: 'u' }]);
  });
});

describe('upsRuntimeMin', () => {
  it('is wh * 0.9 / load * 60', () => {
    expect(upsRuntimeMin(600, 300)).toBeCloseTo(108, 6);
  });
  it.each([
    [0, 100],
    [600, 0],
    [600, -5],
    [Number.NaN, 100],
    [600, Number.NaN],
  ])('is undefined for wh=%s load=%s', (wh, load) => {
    expect(upsRuntimeMin(wh, load)).toBeUndefined();
  });
});
