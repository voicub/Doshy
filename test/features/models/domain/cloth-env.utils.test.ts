import { describe, expect, it } from 'vitest';
import { clothEnvOf } from '@/features/models/domain/cloth-env.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

const state = (entity_id: string, s: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id,
  state: s,
  attributes,
  last_changed: '',
  last_updated: '',
});
const item = (over: Partial<Item>): Item => ({
  id: 'i',
  kind: 'k',
  x: 5,
  y: 1.06,
  rot: 0,
  w: 2,
  d: 0.12,
  h: 2.4,
  ...over,
});
/** A room 0..10 by 0..8 with a wall along y = 1 (running west to east) and a window in it. */
const plan = (items: Item[]): Plan =>
  ({
    walls: [{ id: 'w', a: { x: 0, y: 1 }, b: { x: 10, y: 1 }, style: 'plaster' }],
    openings: [
      {
        id: 'o',
        wallId: 'w',
        t: 0.5,
        width: 1.4,
        type: 'window',
        sill: 0.9,
        height: 1.2,
        entity: 'binary_sensor.win',
      },
    ],
    rooms: [
      {
        id: 'r',
        name: 'Office',
        x: 0,
        y: 0,
        w: 10,
        h: 8,
        color: '#fff',
        floor: 'wood',
        fans: ['fan.office'],
      },
    ],
    items,
  }) as unknown as Plan;
const shape = (kind: string) => (kind === 'wallthing' ? { wall: true } : { wall: false });

describe('what a model curtain feels and hangs against', () => {
  const curtain = item({ id: 'c', kind: 'my_curtain' });

  it('has no air and no boxes in a plain room', () => {
    const env = clothEnvOf(plan([curtain]), {}, curtain, shape);
    expect(env.sources).toEqual([]);
    expect(env.exposure).toBe(0);
    expect(env.colliders).toEqual([]);
  });

  it('an open window gives a draught into the room (the curtain faces +y here) and exposure', () => {
    const states = { 'binary_sensor.win': state('binary_sensor.win', 'on') };
    const env = clothEnvOf(plan([curtain]), states, curtain, shape);
    expect(env.sources).toHaveLength(1);
    expect(env.sources[0].dz).toBeCloseTo(1, 6);
    expect(env.exposure).toBeGreaterThan(0.8);
    const shut = clothEnvOf(
      plan([curtain]),
      { 'binary_sensor.win': state('binary_sensor.win', 'off') },
      curtain,
      shape,
    );
    expect(shut.sources).toEqual([]);
  });

  it('a running fan in the room blows, a stopped one does not', () => {
    const on = clothEnvOf(
      plan([curtain]),
      { 'fan.office': state('fan.office', 'on', { percentage: 100 }) },
      curtain,
      shape,
    );
    expect(on.sources.length).toBe(1);
    const off = clothEnvOf(
      plan([curtain]),
      { 'fan.office': state('fan.office', 'off') },
      curtain,
      shape,
    );
    expect(off.sources).toEqual([]);
  });

  it('a radiator in front becomes a box, a wall piece and the curtain itself do not', () => {
    const radiator = item({ id: 'r1', kind: 'radiator', x: 5.2, y: 1.4, w: 0.8, d: 0.1, h: 0.6 });
    const tv = item({ id: 't', kind: 'wallthing', x: 5.2, y: 1.4, h: 0.6 });
    const env = clothEnvOf(plan([curtain, radiator, tv]), {}, curtain, shape);
    expect(env.colliders).toHaveLength(1);
    expect(env.colliders[0].hx).toBeCloseTo(0.4, 9);
  });

  it('changes its key only when something that matters changes', () => {
    const states = { 'binary_sensor.win': state('binary_sensor.win', 'on') };
    const a = clothEnvOf(plan([curtain]), states, curtain, shape);
    const b = clothEnvOf(
      plan([curtain]),
      { ...states, 'sensor.other': state('sensor.other', '3') },
      curtain,
      shape,
    );
    const c = clothEnvOf(plan([curtain]), {}, curtain, shape);
    expect(a.key).toBe(b.key);
    expect(a.key).not.toBe(c.key);
  });
});
