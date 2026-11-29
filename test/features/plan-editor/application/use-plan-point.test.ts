import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PointerEvent as RPE } from 'react';
import { usePlanPoint } from '@/features/plan-editor/application/use-plan-point';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

type Matrix = { a: number; d: number; e: number; f: number };

/** A pointer event; the fake canvas maps client pixels to plan metres at 1 cm per pixel. */
const ev = (x: number, y: number, init: { shiftKey?: boolean; altKey?: boolean } = {}) =>
  ({
    clientX: x,
    clientY: y,
    pointerId: 7,
    shiftKey: false,
    altKey: false,
    ...init,
  }) as unknown as RPE;

/** `getScreenCTM().inverse()` of a canvas showing 1 px per cm. */
function laidOut() {
  vi.stubGlobal(
    'DOMPoint',
    class {
      constructor(
        private readonly x: number,
        private readonly y: number,
      ) {}
      matrixTransform(m: Matrix) {
        return { x: this.x * m.a + m.e, y: this.y * m.d + m.f };
      }
    },
  );
  const capture = vi.fn();
  const svg = {
    getScreenCTM: () => ({ inverse: () => ({ a: 0.01, d: 0.01, e: 0, f: 0 }) }),
    setPointerCapture: capture,
  } as unknown as SVGSVGElement;
  return { svg: { current: svg }, capture };
}

const view = { current: { cx: 3, cy: 4, w: 10 } };
const WALL = makeWall({ id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } });

describe('usePlanPoint', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan({ walls: [WALL] }) });
  });

  it('reads the pointer in plan metres', () => {
    const { svg } = laidOut();
    const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
    expect(p.rawPt(ev(250, 120))).toEqual({ x: 2.5, y: 1.2 });
  });

  it('falls back to the view centre before the canvas is laid out', () => {
    const p = usePlanPoint({ svg: { current: null }, viewRef: view, px: 0.01, touch: 1 });
    expect(p.rawPt(ev(1, 1))).toEqual({ x: 3, y: 4 });
  });

  it('clamps the pointer to 100 m either way', () => {
    const { svg } = laidOut();
    const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
    expect(p.rawPt(ev(1e7, -1e7))).toEqual({ x: 100, y: -100 });
  });

  it('snaps to the grid of the modifier keys', () => {
    const { svg } = laidOut();
    const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
    expect(p.toPlan(ev(123, 118))).toEqual({ x: 1.25, y: 1.2 });
    expect(p.toPlan(ev(123, 118, { shiftKey: true }))).toEqual({ x: 1.25, y: 1.25 });
    expect(p.toPlan(ev(123, 118, { altKey: true }))).toEqual({ x: 1.23, y: 1.18 });
    expect(p.toPlan(ev(123, 118), 1)).toEqual({ x: 1, y: 1 });
  });

  it('gives the exact pointer with its modifiers', () => {
    const { svg } = laidOut();
    const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
    expect(p.ptrOf(ev(123, 118, { shiftKey: true }))).toEqual({
      x: 1.23,
      y: 1.18,
      shiftKey: true,
      altKey: false,
    });
  });

  it('captures the pointer on the canvas', () => {
    const { svg, capture } = laidOut();
    usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 }).capture(ev(0, 0));
    expect(capture).toHaveBeenCalledWith(7);
  });

  describe('wallPoint', () => {
    it('locks onto a wall end within 20 cm', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.wallPoint(ev(415, 12))).toEqual({ x: 4, y: 0 });
    });

    it('takes the grid when no end is near', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.wallPoint(ev(523, 12))).toEqual({ x: 5.25, y: 0.1 });
    });

    it('does not lock with Alt held', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.wallPoint(ev(403, 2, { altKey: true }))).toEqual({ x: 4.03, y: 0.02 });
    });

    it('skips the ends it is told to', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.wallPoint(ev(403, 2), (q) => q.x === 4)).toEqual({ x: 4.05, y: 0 });
    });

    it('lets a finger reach farther than a mouse', () => {
      const { svg } = laidOut();
      const mouse = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      const finger = usePlanPoint({ svg, viewRef: view, px: 0.02, touch: 2 }); // 18 px reach at 2 cm per px
      const e = ev(430, 0); // 30 cm from the end: out of a mouse's 20 cm, within a finger's 18 px
      expect(mouse.wallPoint(e)).toEqual({ x: 4.3, y: 0 });
      expect(finger.wallPoint(e)).toEqual({ x: 4, y: 0 });
    });
  });

  describe('pillarPoint', () => {
    it('locks onto a wall end, or a wall line, unless Alt is held', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.pillarPoint(ev(405, 5))).toEqual({ x: 4, y: 0 });
      expect(p.pillarPoint(ev(205, 8))).toEqual({ x: 2.05, y: 0 });
      expect(p.pillarPoint(ev(205, 8, { altKey: true }))).toEqual({ x: 2.05, y: 8 / 100 });
    });

    it('can place a given point instead of the pointer', () => {
      const { svg } = laidOut();
      const p = usePlanPoint({ svg, viewRef: view, px: 0.01, touch: 1 });
      expect(p.pillarPoint(ev(0, 0), { x: 7, y: 7 })).toEqual({ x: 7, y: 7 });
    });
  });
});
