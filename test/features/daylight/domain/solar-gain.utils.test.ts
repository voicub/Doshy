import { describe, expect, it } from 'vitest';
import {
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';
import { buildScene, type Neighbour } from '@/features/daylight/domain/daylight-ray.utils';
import { dayLight } from '@/features/daylight/domain/daylight.utils';
import { solarGains, type RoomGain } from '@/features/daylight/domain/solar-gain.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

const place = { lat: 44, lon: 0 };
const YEAR = 2026;
const SOLSTICE = 172;
const clear = Array.from({ length: 24 }, () => 0);

/** A 4 x 4 m room: window S1 (1.5 x 1.2) in the bottom wall (plan y = 4, south at bearing 0) and N1 in the top wall. */
function fixture(bearing = 0): Plan {
  const walls = [
    makeWall({ id: 'N', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } }),
    makeWall({ id: 'S', a: { x: 0, y: 4 }, b: { x: 4, y: 4 } }),
    makeWall({ id: 'W', a: { x: 0, y: 0 }, b: { x: 0, y: 4 } }),
    makeWall({ id: 'E', a: { x: 4, y: 0 }, b: { x: 4, y: 4 } }),
  ];
  const win = { type: 'window' as const, width: 1.5, height: 1.2, sill: 0.9 };
  return makePlan({
    walls,
    rooms: [makeRoom({ id: 'r', name: 'Living', w: 4, h: 4 })],
    openings: [
      makeOpening({ id: 'S1', wallId: 'S', ...win }),
      makeOpening({ id: 'N1', wallId: 'N', ...win }),
    ],
    bearing,
  });
}

function gains(
  plan: Plan,
  opts: {
    neighbours?: Neighbour[];
    cloud?: number[];
    blinds?: (id: string, hour: number) => number;
  } = {},
): RoomGain {
  const offsetMin = 0;
  expect(dayLight(place, YEAR, SOLSTICE, offsetMin).rise).not.toBeNull();
  const [room] = solarGains({
    plan,
    scene: buildScene(plan, opts.neighbours),
    place,
    year: YEAR,
    doy: SOLSTICE,
    offsetMin,
    cloud: opts.cloud ?? clear,
    glassG: 0.6,
    blinds: opts.blinds,
  });
  return room;
}
const win = (r: RoomGain, id: string) => r.windows.find((w) => w.openingId === id)!;

describe('solarGains', () => {
  it('lists the room with its floor area and its two windows', () => {
    const r = gains(fixture());
    expect(r.roomId).toBe('r');
    expect(r.floorArea).toBeCloseTo(16, 9);
    expect(r.windows.map((w) => w.openingId).sort()).toEqual(['N1', 'S1']);
    expect(win(r, 'S1').area).toBeCloseTo(1.5 * 1.2 * 0.8, 9);
    expect(r.kwh).toBeCloseTo(r.windows[0].kwh + r.windows[1].kwh, 9);
    expect(r.wattsPerM2Peak).toBeCloseTo(r.peak / 16, 9);
  });

  it('gives a south window large midday power and a north window far less', () => {
    const r = gains(fixture());
    const s = win(r, 'S1');
    const n = win(r, 'N1');
    expect(s.hourly[12]).toBeGreaterThan(150);
    expect(s.kwh).toBeGreaterThan(n.kwh * 1.4);
    expect(s.peak).toBeGreaterThan(n.peak * 1.5);
    expect(s.hourly[12]).toBeGreaterThan(s.hourly[6] * 1.3);
    expect(r.hourly[2]).toBe(0);
    expect(r.hourly[23]).toBe(0);
  });

  it('lets no direct beam in while the sun is behind the wall', () => {
    const s = win(gains(fixture()), 'S1');
    const diffuseOnly = win(gains(fixture(), { cloud: Array.from({ length: 24 }, () => 1) }), 'S1');
    // at 06:00 the solstice sun is north of east: only sky light reaches a south window, cloud only adds diffuse
    expect(s.hourly[6]).toBeLessThan(diffuseOnly.hourly[6] * 1.01 + 40);
    expect(s.hourly[6]).toBeLessThan(s.hourly[12] / 2);
  });

  it('is cut by a neighbouring block in front of the south window', () => {
    const wall: Neighbour = {
      ring: [
        [-10, 6],
        [14, 6],
        [14, 8],
        [-10, 8],
      ],
      bottom: 0,
      top: 40,
    };
    const open = win(gains(fixture()), 'S1');
    const shaded = win(gains(fixture(), { neighbours: [wall] }), 'S1');
    expect(shaded.kwh).toBeLessThan(open.kwh * 0.6);
    expect(shaded.hourly[12]).toBeLessThan(open.hourly[12] * 0.5);
  });

  it('turns with the plan bearing: at 180 degrees the top wall faces south', () => {
    const r = gains(fixture(180));
    expect(win(r, 'N1').kwh).toBeGreaterThan(win(r, 'S1').kwh * 1.4);
  });

  it('is reduced by cloud and by closed blinds', () => {
    const base = gains(fixture());
    const cloudy = gains(fixture(), { cloud: Array.from({ length: 24 }, () => 1) });
    const blinded = gains(fixture(), {
      blinds: (id, h) => (id === 'S1' && h >= 10 && h < 15 ? 0.25 : 1),
    });
    // cloud cuts the beam by 85 % and adds some sky light: a south window at noon loses, a shaded north window gains
    expect(win(cloudy, 'S1').hourly[12]).toBeLessThan(win(base, 'S1').hourly[12] * 0.9);
    expect(blinded.hourly[12]).toBeLessThan(base.hourly[12]);
    expect(win(blinded, 'S1').hourly[12]).toBeCloseTo(win(base, 'S1').hourly[12] * 0.25, 6);
    expect(win(blinded, 'N1').hourly[12]).toBeCloseTo(win(base, 'N1').hourly[12], 6);
    expect(win(blinded, 'S1').hourly[8]).toBeCloseTo(win(base, 'S1').hourly[8], 6);
  });

  it('skips outdoor floors and tiny rooms, and reports windowless rooms with zeros', () => {
    const plan = fixture();
    plan.rooms.push(
      makeRoom({ id: 'g', name: 'Terrace', x: 10, y: 0, w: 4, h: 4, floor: 'grass' }),
      makeRoom({ id: 'c', name: 'Closet', x: 20, y: 0, w: 0.8, h: 0.8 }),
      makeRoom({ id: 'b', name: 'Bath', x: 30, y: 0, w: 2, h: 2 }),
    );
    const out = solarGains({
      plan,
      scene: buildScene(plan),
      place,
      year: YEAR,
      doy: SOLSTICE,
      offsetMin: 0,
      cloud: clear,
      glassG: 0.6,
    });
    expect(out.map((r) => r.roomId)).toEqual(['r', 'b']);
    expect(out[1].kwh).toBe(0);
    expect(out[1].peak).toBe(0);
  });
});
