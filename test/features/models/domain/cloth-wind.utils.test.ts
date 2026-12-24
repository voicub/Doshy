import { describe, expect, it } from 'vitest';
import {
  airAt,
  airSources,
  exposureOf,
  outdoorSource,
  pickColliders,
  toLocal,
  type AirSource,
} from '@/features/models/domain/cloth-wind.utils';

describe('wind sources', () => {
  const at = { x: 5, y: 5 };
  it('turns a plan vector into the piece frame: a piece turned 90 degrees sees plan +y as its +x', () => {
    const l = toLocal(90, 0, 1);
    expect(l.x).toBeCloseTo(1, 9);
    expect(l.z).toBeCloseTo(0, 9);
    const f = toLocal(90, -1, 0); // the forward of a piece turned 90 degrees is plan (-sin, cos) = (-1, 0)
    expect(f.z).toBeCloseTo(1, 9);
  });

  it('has no air with nothing open and no fan', () => {
    expect(airSources({ at, rotDeg: 0, openings: [], fans: [] })).toEqual([]);
    expect(exposureOf({ at, openings: [] })).toBe(0);
  });

  it('an open window beside the curtain blows into the room and fades with distance', () => {
    const near = airSources({
      at,
      rotDeg: 0,
      openings: [{ at: { x: 5, y: 4.5 }, inward: { x: 0, y: 1 } }],
      fans: [],
    });
    const far = airSources({
      at,
      rotDeg: 0,
      openings: [{ at: { x: 5, y: 2 }, inward: { x: 0, y: 1 } }],
      fans: [],
    });
    expect(near).toHaveLength(1);
    expect(near[0].dz).toBeCloseTo(1, 9);
    expect(near[0].ms).toBeGreaterThan(1);
    expect(far).toEqual([]); // out of reach
    expect(
      exposureOf({ at, openings: [{ at: { x: 5, y: 4.5 }, inward: { x: 0, y: 1 } }] }),
    ).toBeGreaterThan(0.5);
  });

  it('a running fan blows from itself toward the curtain, harder when faster and nearer', () => {
    const slow = airSources({
      at,
      rotDeg: 0,
      openings: [],
      fans: [{ at: { x: 5, y: 8 }, speed: 0.3 }],
    });
    const fast = airSources({
      at,
      rotDeg: 0,
      openings: [],
      fans: [{ at: { x: 5, y: 8 }, speed: 1 }],
    });
    expect(fast[0].dz).toBeCloseTo(-1, 9); // from +y toward -y
    expect(fast[0].ms).toBeGreaterThan(slow[0].ms);
    expect(
      airSources({ at, rotDeg: 0, openings: [], fans: [{ at: { x: 5, y: 8 }, speed: 0 }] }),
    ).toEqual([]);
    expect(
      airSources({ at, rotDeg: 0, openings: [], fans: [{ at: { x: 5, y: 20 }, speed: 1 }] }),
    ).toEqual([]);
  });

  it('the outdoor wind blows only through an open window and only when there is wind', () => {
    const out: AirSource = { dx: 0, dz: 0, ms: 0, gusty: 0 };
    const wind = { ms: 8, gust: 0.5, dirX: 0, dirZ: 1 };
    expect(outdoorSource(out, wind, 0, 0).ms).toBe(0);
    expect(outdoorSource(out, { ...wind, ms: 0 }, 1, 0).ms).toBe(0);
    expect(outdoorSource(out, wind, 1, 0).ms).toBeGreaterThan(1);
    expect(outdoorSource(out, wind, 1, 0).dz).toBeCloseTo(1, 9);
  });

  it('adds the sources, caps the speed and is the same for the same clock and seed', () => {
    const s: AirSource[] = [
      { dx: 0, dz: 1, ms: 10, gusty: 0.5 },
      { dx: 0, dz: 1, ms: 10, gusty: 0 },
    ];
    const a = { x: 0, y: 0, z: 0, flutter: 0 };
    const b = { x: 0, y: 0, z: 0, flutter: 0 };
    airAt(s, 3.3, 1.2, a);
    airAt(s, 3.3, 1.2, b);
    expect(a).toEqual(b);
    expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(4.0001);
    expect(a.flutter).toBe(0.5);
    expect(airAt([], 1, 1, b)).toEqual({ x: 0, y: 0, z: 0, flutter: 0 });
  });
});

describe('colliders', () => {
  const curtain = { at: { x: 5, y: 5 }, rotDeg: 0, w: 2, d: 0.12, h: 2.4, elev: 0 };
  const box = (x: number, y: number, over = {}) => ({
    at: { x, y },
    rotDeg: 0,
    w: 1,
    d: 0.3,
    y0: 0,
    y1: 0.6,
    ...over,
  });

  it('picks a radiator in front of the curtain, in the piece frame', () => {
    const [c] = pickColliders(curtain, [box(5.4, 5.3)]);
    expect(c.cx).toBeCloseTo(0.4, 9);
    expect(c.cz).toBeCloseTo(0.3, 9);
    expect(c.hx).toBe(0.5);
    expect(c.y1).toBe(0.6);
  });

  it('skips rugs, far pieces, pieces above the cloth and pieces behind the wall', () => {
    expect(pickColliders(curtain, [box(5, 5.3, { y1: 0.05 })])).toEqual([]);
    expect(pickColliders(curtain, [box(9, 9)])).toEqual([]);
    expect(pickColliders(curtain, [box(5, 5.3, { y0: 2.6, y1: 2.9 })])).toEqual([]);
    expect(pickColliders(curtain, [box(5, 3, { w: 0.2, d: 0.2 })])).toEqual([]);
  });

  it('keeps the four nearest', () => {
    const many = [1, 2, 3, 4, 5, 6].map((i) => box(5 + i * 0.1, 5.3));
    const picked = pickColliders(curtain, many);
    expect(picked).toHaveLength(4);
    expect(picked.map((p) => p.cx)).toEqual([0.1, 0.2, 0.3, 0.4].map((n) => expect.closeTo(n, 9)));
  });

  it('turns a piece standing across the curtain', () => {
    const [c] = pickColliders({ ...curtain, rotDeg: 90 }, [box(4.7, 5.4, { rotDeg: 90 })]);
    expect(c.cos).toBeCloseTo(1, 9);
    expect(c.sin).toBeCloseTo(0, 9);
  });
});
