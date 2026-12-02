import { describe, expect, it } from 'vitest';
import { flatOutdoorDay, presetOutdoorDay } from '@/features/daylight/domain/outdoor-day.utils';
import {
  overheatDay,
  overheatSentence,
  rankRooms,
  type RoomHeat,
} from '@/features/daylight/domain/overheat.utils';
import type { RoomGain } from '@/features/daylight/domain/solar-gain.utils';
import { resolveThermal } from '@/features/thermal/domain/thermal.model';

const base = resolveThermal({}).overheat;
const outdoor = presetOutdoorDay(12, 25);

/** A room with a sun bell between 09:00 and 17:00 peaking at `peakW` around 13:00. */
function gain(id: string, peakW: number, floorArea = 16): RoomGain {
  const hourly = Array.from({ length: 24 }, (_, h) =>
    h >= 9 && h <= 17 ? peakW * Math.sin((Math.PI * (h - 8.5)) / 9.5) ** 2 : 0,
  );
  const peak = Math.max(...hourly);
  return {
    roomId: id,
    roomName: id,
    floorArea,
    hourly,
    kwh: hourly.reduce((s, v) => s + v, 0) / 1000,
    peak,
    peakHour: hourly.indexOf(peak),
    windows: [],
    wattsPerM2Peak: peak / floorArea,
  };
}
const run = (g: RoomGain, s = base, o = outdoor) =>
  overheatDay({ gains: [g], outdoor: o, settings: s })[0];

describe('overheatDay', () => {
  it('stays on the outdoor mean plus gain/H for a flat day without sun', () => {
    const r = run(gain('a', 0), base, flatOutdoorDay(20, 0));
    const expected = 20 + base.internalGain / base.lossPerM2;
    expect(r.peak).toBeCloseTo(expected, 6);
    expect(r.hoursAbove).toBe(base.limit < expected ? 24 : 0);
    expect(r.risk).toBe('low');
    expect(r.hourly).toHaveLength(24);
  });

  it('gives more hours above with more glass or less loss', () => {
    const few = run(gain('a', 500));
    const more = run(gain('a', 1100));
    const tight = run(gain('a', 500), { ...base, lossPerM2: 0.7 });
    expect(more.hoursAbove).toBeGreaterThan(few.hoursAbove);
    expect(more.peak).toBeGreaterThan(few.peak);
    expect(tight.hoursAbove).toBeGreaterThan(few.hoursAbove);
  });

  it('peaks lower and later in a heavy room than in a light one', () => {
    const g = gain('a', 1200);
    const light = run(g, { ...base, mass: 'light' });
    const heavy = run(g, { ...base, mass: 'heavy' });
    expect(heavy.peak - Math.min(...heavy.hourly)).toBeLessThan(
      light.peak - Math.min(...light.hourly),
    );
    expect(heavy.peakHour).toBeGreaterThanOrEqual(light.peakHour);
  });

  it('is periodic: the last hour leads into the first and the result is deterministic', () => {
    const g = gain('a', 1000);
    const a = run(g);
    const b = run(g);
    expect(b).toEqual(a);
    expect(Math.abs(a.hourly[0] - run(g, base, outdoor).hourly[0])).toBe(0);
    // the state after the second day matches its start: hour 23 to hour 0 moves by one hour of drift only
    expect(Math.abs(a.hourly[0] - a.hourly[23])).toBeLessThan(1);
  });

  it('classifies risk', () => {
    expect(run(gain('a', 0), base, flatOutdoorDay(15, 0)).risk).toBe('low');
    expect(run(gain('a', 2500)).risk).toBe('high');
    expect(run(gain('a', 0), { ...base, limit: 99 }).hoursAbove).toBe(0);
  });

  it('suggests blinds around the solar peak that cut the hours above', () => {
    const r = run(gain('a', 1100));
    expect(r.hoursAbove).toBeGreaterThan(0);
    expect(r.blinds).toBeDefined();
    const b = r.blinds!;
    expect(b.fromHour).toBeLessThan(13);
    expect(b.toHour).toBeGreaterThan(13);
    expect(b.hoursAboveWith).toBeLessThan(r.hoursAbove);
    expect(b.saves).toBeGreaterThan(0);
  });

  it('gives no blinds advice when the room is never too warm', () => {
    expect(run(gain('a', 0), base, flatOutdoorDay(15, 0)).blinds).toBeUndefined();
  });
});

describe('rankRooms', () => {
  it('orders by hours above, then peak', () => {
    const mk = (roomId: string, hoursAbove: number, peak: number): RoomHeat => ({
      roomId,
      roomName: roomId,
      hourly: [],
      peak,
      peakHour: 14,
      hoursAbove,
      gainKwh: 0,
      risk: 'low',
    });
    const order = rankRooms([mk('a', 1, 30), mk('b', 3, 27), mk('c', 1, 31), mk('d', 0, 40)]);
    expect(order.map((r) => r.roomId)).toEqual(['b', 'c', 'a', 'd']);
  });
});

describe('overheatSentence', () => {
  const heat: RoomHeat = {
    roomId: 'l',
    roomName: 'Living room',
    hourly: [],
    peak: 29.43,
    peakHour: 17,
    hoursAbove: 5.1,
    gainKwh: 4,
    risk: 'high',
    blinds: { fromHour: 11, toHour: 17, hoursAboveWith: 1, saves: 2 },
  };
  it('writes the plain sentence', () => {
    expect(overheatSentence(heat, 26)).toBe(
      'Living room: about 5 hours above 26 C, peaking at 29.4 C around 17:00 (estimated). Close the blinds 11:00 to 17:00 to cut it to 1 hour.',
    );
  });
  it('has no dashes or emoji', () => {
    expect(overheatSentence({ ...heat, blinds: undefined }, 26)).not.toMatch(
      /[\u2013\u2014]|\p{Extended_Pictographic}/u,
    );
  });
  it('handles a cool room', () => {
    expect(overheatSentence({ ...heat, hoursAbove: 0, peak: 24, blinds: undefined }, 26)).toContain(
      'stays at or below 26 C',
    );
  });
});
