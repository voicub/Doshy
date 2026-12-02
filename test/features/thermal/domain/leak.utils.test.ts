import { describe, expect, it } from 'vitest';
import {
  MAX_ACH,
  draftArrows,
  isLeakOpen,
  leakNow,
  leakOpenings,
  leakOverRange,
  leakPower,
  leakSentence,
  roomVolume,
  type LeakRoom,
} from '@/features/thermal/domain/leak.utils';
import { resolveThermal } from '@/features/thermal/domain/thermal.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { Series } from '@/features/live/domain/stats.utils';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => ({
  id,
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
  style: 'plaster' as const,
});
const room = (
  id: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra = {},
) => ({ id, name, x, y, w, h, floor: 'wood' as const, color: '#fff', ...extra });
const opening = (
  id: string,
  wallId: string,
  t: number,
  type: 'window' | 'door',
  entity?: string,
) => ({
  id,
  wallId,
  t,
  width: 1,
  type,
  sill: 0,
  height: 1.2,
  entity,
});

// Bedroom A (3 x 4 plus a 1 m2 nook), office B (3 x 4); windows on the north wall, a door between the rooms.
const plan: Plan = {
  walls: [wall('n', 0, 0, 6, 0), wall('mid', 3, 0, 3, 4)],
  rooms: [
    room('a', 'Bedroom', 0, 0, 3, 4),
    room('b', 'Office', 3, 0, 3, 4),
    room('a2', 'Nook', 0, 4, 1, 1, { parent: 'a' }),
  ],
  openings: [
    opening('w1', 'n', 0.25, 'window', 'binary_sensor.bed_window'),
    opening('d1', 'mid', 0.5, 'door', 'binary_sensor.mid_door'),
    opening('w2', 'n', 0.75, 'window', 'binary_sensor.off_window'),
    opening('w3', 'n', 0.1, 'window'),
  ],
  items: [],
};
const st = (entity_id: string, state: string): HAState => ({ entity_id, state, attributes: {} });
const settings = resolveThermal(plan);

describe('leakPower', () => {
  const window = { area: 1.0 * 1.2, height: 1.2 };
  const base = { tIn: 20, tOut: 0, openings: [window], openFraction: 1, windMs: 2, ventScale: 1 };

  it('worked example: a 1.0 x 1.2 m window fully open at dT 20 K and wind 2 m/s leaks a few kW', () => {
    const r = leakPower({ ...base, volume: 100 });
    // buoyancy 0.6 * 1.2 / 3 * sqrt(9.81 * 1.2 * 20 / 283.15) = 0.219, wind 0.025 * 1.2 * 2 = 0.06
    expect(r.flow).toBeCloseTo(0.279, 2);
    expect(r.ach).toBeCloseTo(10, 0);
    expect(r.watts).toBeGreaterThan(5000);
    expect(r.watts).toBeLessThan(8000);
  });

  it('in a 40 m3 room the same window is capped by the air change limit and stays at kW scale', () => {
    const r = leakPower({ ...base, volume: 40 });
    expect(r.ach).toBeCloseTo(MAX_ACH, 6);
    expect(r.watts).toBeGreaterThan(2000);
    expect(r.watts).toBeLessThan(8000);
  });

  it('caps the air changes at 20 per hour for a tiny room', () => {
    const r = leakPower({ ...base, volume: 5 });
    expect(r.ach).toBeCloseTo(20, 6);
    expect(r.watts).toBeCloseTo((1200 * 20 * 5 * 20) / 3600, 6);
  });

  it('is zero without a temperature difference, openings or volume', () => {
    const zero = { flow: 0, ach: 0, watts: 0 };
    expect(leakPower({ ...base, tOut: 25, volume: 40 })).toEqual(zero);
    expect(leakPower({ ...base, openings: [], volume: 40 })).toEqual(zero);
    expect(leakPower({ ...base, volume: 0 })).toEqual(zero);
  });

  it('scales with ventScale and openFraction', () => {
    const one = leakPower({ ...base, volume: 1000 }).flow;
    expect(leakPower({ ...base, volume: 1000, ventScale: 2 }).flow).toBeCloseTo(2 * one, 9);
    expect(leakPower({ ...base, volume: 1000, openFraction: 0.5 }).flow).toBeCloseTo(one / 2, 9);
  });
});

describe('openings and volume', () => {
  it('keeps exterior openings that have an entity, tied to their room', () => {
    const list = leakOpenings(plan);
    expect(list.map((o) => [o.openingId, o.roomId, o.type]).sort()).toEqual([
      ['w1', 'a', 'window'],
      ['w2', 'b', 'window'],
    ]);
    expect(list[0]).toMatchObject({ x: 1.5, y: 0, width: 1, height: 1.2 });
  });

  it('counts tilted and opening states as open', () => {
    for (const s of ['on', 'open', 'opening', 'tilted', 'tilt']) expect(isLeakOpen(s)).toBe(true);
    for (const s of ['off', 'closed', 'unavailable', undefined]) expect(isLeakOpen(s)).toBe(false);
  });

  it('room volume adds the alcove and uses the wall height', () => {
    expect(roomVolume(plan, plan.rooms[0])).toBeCloseTo((12 + 1) * 2.58, 9);
    const tall: Plan = {
      ...plan,
      levels: [{ id: 'L0', name: 'G', elevation: 0, height: 3 }],
    };
    expect(roomVolume(tall, tall.rooms[1])).toBeCloseTo(12 * 3, 9);
  });
});

describe('leakNow', () => {
  const ctx = (over = {}) => ({
    tOutOf: () => 0 as number | undefined,
    tInOf: (id: string) => (id === 'b' ? 23 : 21) as number | undefined,
    roomHeating: (id: string) => id === 'a',
    settings,
    ...over,
  });

  it('lists only open openings, with the heating flag', () => {
    const r = leakNow(plan, { 'binary_sensor.bed_window': st('x', 'on') }, ctx());
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ roomId: 'a', roomName: 'Bedroom', heating: true });
    expect(r[0].watts).toBeGreaterThan(500);
  });

  it('sorts rooms by watts and skips rooms with no indoor temperature', () => {
    const states = {
      'binary_sensor.bed_window': st('x', 'open'),
      'binary_sensor.off_window': st('y', 'tilted'),
    };
    expect(leakNow(plan, states, ctx()).map((l) => l.roomId)).toEqual(['b', 'a']);
    const noB = ctx({ tInOf: (id: string) => (id === 'b' ? undefined : 21) });
    expect(leakNow(plan, states, noB).map((l) => l.roomId)).toEqual(['a']);
    expect(leakNow(plan, states, ctx({ tOutOf: () => undefined }))).toEqual([]);
  });
});

describe('leakOverRange', () => {
  const T0 = Date.UTC(2026, 0, 10, 0, 0);
  const H = 3_600_000;
  const series: Record<string, Series> = {
    'binary_sensor.bed_window': {
      kind: 'state',
      changes: [
        { t: T0 - H, s: 'off' },
        { t: T0 + H, s: 'on' },
        { t: T0 + 2 * H, s: 'off' },
      ],
    },
    'sensor.bed_t': { kind: 'num', t: [T0 - H], v: [20] },
    'sensor.out_t': { kind: 'num', t: [T0 - H], v: [0] },
  };
  const args = {
    plan,
    from: T0,
    to: T0 + 3 * H,
    series,
    tInEntity: (id: string) => (id === 'a' ? 'sensor.bed_t' : undefined),
    tOutEntity: 'sensor.out_t',
    settings,
  };

  it('integrates the watts over the open hour', () => {
    const watts = leakPower({
      tIn: 20,
      tOut: 0,
      volume: roomVolume(plan, plan.rooms[0]),
      openings: [{ area: 1.2, height: 1.2 }],
      windMs: settings.leak.windMs,
      openFraction: settings.leak.openFraction,
      ventScale: settings.leak.ventScale,
    }).watts;
    const r = leakOverRange(args);
    expect(r.rooms).toHaveLength(1);
    expect(r.rooms[0]).toMatchObject({ roomId: 'a', openMs: H });
    expect(r.rooms[0].kwh).toBeCloseTo(watts / 1000, 6);
    expect(r.rooms[0].peakWatts).toBeCloseTo(watts, 6);
    expect(r.rooms[0].events).toEqual([{ start: T0 + H, end: T0 + 2 * H, kwh: r.rooms[0].kwh }]);
    expect(r.totalKwh).toBeCloseTo(r.rooms[0].kwh, 9);
    expect(r.cost).toBeUndefined();
  });

  it('prices the energy when a price is set', () => {
    const priced = { ...settings, leak: { ...settings.leak, pricePerKwh: 0.25 } };
    const r = leakOverRange({ ...args, settings: priced });
    expect(r.cost).toBeCloseTo(r.totalKwh * 0.25, 9);
  });

  it('counts no heat while it is colder inside than outside, and uses the fallback outdoor value', () => {
    const warmOut = { ...series, 'sensor.out_t': { kind: 'num' as const, t: [T0 - H], v: [25] } };
    expect(leakOverRange({ ...args, series: warmOut }).totalKwh).toBe(0);
    const noOut = leakOverRange({ ...args, tOutEntity: undefined, fallbackTOut: 0 });
    expect(noOut.totalKwh).toBeGreaterThan(0);
    expect(leakOverRange({ ...args, tOutEntity: undefined }).totalKwh).toBe(0);
  });

  it('reports nothing for a window that stayed closed', () => {
    const closed = {
      ...series,
      'binary_sensor.bed_window': { kind: 'state' as const, changes: [{ t: T0 - H, s: 'off' }] },
    };
    expect(leakOverRange({ ...args, series: closed })).toEqual({ rooms: [], totalKwh: 0 });
  });
});

describe('draft arrows and sentence', () => {
  const opening1 = leakOpenings(plan)[0];
  const leak = (over: Partial<LeakRoom> = {}): LeakRoom => ({
    roomId: 'a',
    roomName: 'Living room',
    watts: 2100,
    ach: 8,
    openings: [opening1],
    heating: false,
    ...over,
  });

  it('draws one arrow per open opening toward the room centre, never past it', () => {
    const [arrow] = draftArrows(plan, [leak()]);
    expect(arrow.from).toEqual({ x: 1.5, y: 0 });
    expect(arrow.to.x).toBeCloseTo(1.5, 9);
    expect(arrow.to.y).toBeGreaterThan(0);
    expect(arrow.to.y).toBeLessThanOrEqual(2);
    expect(draftArrows(plan, [leak({ watts: 1e9 })])[0].to.y).toBeLessThanOrEqual(2);
    expect(draftArrows(plan, [leak({ roomId: 'nope' })])).toEqual([]);
  });

  it('writes one plain sentence in kW or W, with the heating note', () => {
    expect(leakSentence(leak())).toBe(
      'Living room: window open, about 2.1 kW of heat is leaving (estimated).',
    );
    expect(leakSentence(leak({ watts: 450, heating: true }))).toBe(
      'Living room: window open, about 450 W of heat is leaving while the heating is on (estimated).',
    );
    const door = { ...opening1, type: 'door' as const };
    expect(leakSentence(leak({ openings: [door, opening1] }))).toContain('window and door open');
  });
});
