import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { gearLeds } from '@/features/racks/domain/rack-leds.utils';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';
import {
  flicker,
  ledLook,
  ledPlaces,
  rackLedPlaces,
  type LedCtx,
} from '@/features/racks/domain/rack-rig-led.utils';
import { posesOf } from '@/features/racks/domain/rack-rig-merge.utils';
import { gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const spec = CATALOG[rack.kind].rack!;
const front = gearItem('f', 'rg_switch_24', { rack: 'r', u: 3 });
const rear = gearItem('b', 'rg_server_1u', { rack: 'r', u: 3, face: 'rear' });
const half = gearItem('h', 'rg_switch_half_8', { rack: 'r', u: 8, slot: 1 });
const gear = rigGearOf([rack, front, rear, half], 'r');

const ctx = (over: Partial<LedCtx> = {}): LedCtx => ({
  status: 'on',
  activity: 0,
  blink: true,
  tick: 0,
  locating: false,
  ...over,
});

describe('ledPlaces', () => {
  it('puts a front piece LEDs on its faceplate at the pose, quad facing front', () => {
    const places = rackLedPlaces(spec, gear);
    const pose = posesOf(spec, gear)[0]!;
    const led = gearLeds(CATALOG['rg_switch_24'])[0];
    const first = places.find((p) => p.dev === 0)!;
    expect(first.pos[0]).toBeCloseTo(pose.x + led.p[0], 9);
    expect(first.pos[1]).toBeCloseTo(pose.y + led.p[1], 9);
    expect(first.pos[2]).toBeCloseTo(pose.z + led.p[2], 9);
    expect(first.rot).toBe(0);
    expect(first.pos[2]).toBeCloseTo(spec.front + 0.0005, 6); // faceplate at the front rail plane, 0.5 mm out
  });

  it('turns a rear piece around: its LEDs sit at the rear rail plane facing backward, x mirrored', () => {
    const places = rackLedPlaces(spec, gear);
    const dev = gear.findIndex((g) => g.id === 'b');
    const pose = posesOf(spec, gear)[dev]!;
    const led = gearLeds(CATALOG['rg_server_1u'])[0];
    const p = places.find((q) => q.dev === dev)!;
    expect(p.rot).toBe(180);
    expect(p.pos[0]).toBeCloseTo(pose.x - led.p[0], 9);
    expect(p.pos[2]).toBeCloseTo(pose.z - led.p[2], 9);
    expect(p.pos[2]).toBeCloseTo(spec.front - spec.depth - 0.0005, 6);
  });

  it('keeps every LED of a half width piece on its own half of the row', () => {
    const dev = gear.findIndex((g) => g.id === 'h');
    for (const p of rackLedPlaces(spec, gear).filter((q) => q.dev === dev))
      expect(p.pos[0]).toBeGreaterThan(0);
  });

  it('numbers every piece LED and skips a piece without a pose', () => {
    const all = ledPlaces(gear, [null, null, null]);
    expect(all).toEqual([]);
    const some = rackLedPlaces(spec, gear);
    expect(some.length).toBe(gear.reduce((n, g) => n + gearLeds(CATALOG[g.kind]).length, 0));
  });
});

describe('ledLook', () => {
  it('shows the power LED by status: green on, amber on a problem, dim grey unknown, dark off', () => {
    expect(ledLook('power', 0, ctx())).toEqual({ tone: 'ok', k: 1 });
    expect(ledLook('power', 0, ctx({ status: 'problem' }))).toEqual({ tone: 'warn', k: 1 });
    expect(ledLook('power', 0, ctx({ status: 'unknown' })).tone).toBe('idle');
    expect(ledLook('power', 0, ctx({ status: 'off' })).tone).toBe('off');
  });

  it('lights link and drive LEDs while the piece is on and darkens them otherwise', () => {
    expect(ledLook('link', 3, ctx()).tone).toBe('ok');
    expect(ledLook('drive', 1, ctx()).tone).toBe('info');
    for (const kind of ['link', 'drive'] as const) {
      expect(ledLook(kind, 0, ctx({ status: 'off' })).tone).toBe('off');
      expect(ledLook(kind, 0, ctx({ status: 'unknown' })).tone).toBe('off');
    }
  });

  it('is red on the alert LED only for a problem', () => {
    expect(ledLook('alert', 0, ctx({ status: 'problem' })).tone).toBe('bad');
    for (const status of ['on', 'off', 'unknown'] as const)
      expect(ledLook('alert', 0, ctx({ status })).tone).toBe('off');
  });

  it('lights battery bars up to the reading and colours them by how few are left', () => {
    expect(ledLook('battery', 0, ctx({ bars: 3 })).tone).toBe('ok');
    expect(ledLook('battery', 2, ctx({ bars: 3 })).tone).toBe('ok');
    expect(ledLook('battery', 3, ctx({ bars: 3 })).tone).toBe('off');
    expect(ledLook('battery', 0, ctx({ bars: 2 })).tone).toBe('warn');
    expect(ledLook('battery', 0, ctx({ bars: 1 })).tone).toBe('bad');
    expect(ledLook('battery', 0, ctx({ bars: 0 })).tone).toBe('off');
    expect(ledLook('battery', 4, ctx({ bars: 5 })).tone).toBe('ok');
    expect(ledLook('battery', 1, ctx()).tone).toBe('idle'); // no reading: a dim gauge while the piece is on
    expect(ledLook('battery', 1, ctx({ status: 'off' })).tone).toBe('off');
  });

  it('blinks the activity LED in proportion to how busy the piece is, and keeps it lit when blinking is off', () => {
    const lit = (activity: number) => {
      let n = 0;
      for (let tick = 0; tick < 400; tick++)
        if (ledLook('activity', 2, ctx({ activity, tick })).k === 1) n++;
      return n / 400;
    };
    expect(lit(1)).toBe(1);
    expect(lit(0.5)).toBeGreaterThan(0.45);
    expect(lit(0.5)).toBeLessThan(0.8);
    expect(lit(0.25)).toBeLessThan(lit(0.75));
    expect(ledLook('activity', 2, ctx({ activity: 0 })).k).toBeLessThan(0.5); // idle: a steady glimmer
    expect(ledLook('activity', 0, ctx({ status: 'off', activity: 1 })).tone).toBe('off');
    const still = ledLook('activity', 0, ctx({ activity: 0.5, blink: false, tick: 7 }));
    expect(still).toEqual(ledLook('activity', 0, ctx({ activity: 0.5, blink: false, tick: 8 })));
    expect(still.k).toBeGreaterThan(0.5);
  });

  it('flashes every LED of a located piece hot, and holds them lit when blinking is off', () => {
    expect(ledLook('power', 0, ctx({ locating: true, tick: 0 }))).toEqual({ tone: 'hot', k: 1 });
    expect(ledLook('drive', 1, ctx({ locating: true, tick: 1, status: 'off' })).tone).toBe('off');
    expect(ledLook('alert', 0, ctx({ locating: true, tick: 2 })).tone).toBe('hot');
    expect(ledLook('power', 0, ctx({ locating: true, tick: 1, blink: false })).tone).toBe('hot');
  });
});

describe('flicker', () => {
  it('is deterministic and spread over 0..1', () => {
    expect(flicker(3, 9)).toBe(flicker(3, 9));
    const values = Array.from({ length: 200 }, (_, t) => flicker(1, t));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(new Set(values).size).toBeGreaterThan(100);
  });
});
