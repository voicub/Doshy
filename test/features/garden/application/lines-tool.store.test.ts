import type { PointerEvent as RPE } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import {
  linesCancel,
  linesDown,
  linesFinish,
  linesPoint,
  useLinesDraft,
  type LinesPointer,
} from '@/features/garden/application/lines-tool.store';
import { useLinesUi } from '@/features/garden/application/lines-ui.store';
import type { Pt } from '@/features/plans/domain/plan.model';
import { makeGroundPath } from '@test/features/garden/domain/ground.fixture';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const A = { x: 0, y: 0 };
const B = { x: 10, y: 0 };
const event = (altKey = false) => ({ altKey }) as unknown as RPE;
const pointer = (at: Pt, raw: Pt = at): LinesPointer => ({
  wallPoint: () => ({ x: 99, y: 99 }),
  toPlan: () => at,
  rawPt: () => raw,
});
const gesture = () => ({ begin: vi.fn(), end: vi.fn() });
const plan = () => useStore.getState().plan;
const draw = (...points: Pt[]) => points.forEach(linesDown);

describe('lines tool store', () => {
  beforeEach(() => {
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan() });
    useLinesUi.setState(useLinesUi.getInitialState(), true);
    useLinesDraft.setState({ points: [] });
  });

  describe('linesPoint', () => {
    it('snaps fences like walls', () => {
      useLinesUi.getState().pickFence('fence_picket');

      expect(linesPoint(pointer({ x: 1, y: 1 }), event())).toEqual({ x: 99, y: 99 });
    });

    it('lands on the grid point, or on the exact point with Alt', () => {
      const p = pointer({ x: 1, y: 1 }, { x: 1.04, y: 0.97 });

      expect(linesPoint(p, event())).toEqual({ x: 1, y: 1 });
      expect(linesPoint(p, event(true))).toEqual({ x: 1, y: 1 });
    });

    it('joins the end of an existing path that is close enough', () => {
      useStore.setState({
        plan: makePlan({
          paths: [makeGroundPath({ points: [A, B] })],
        }),
      });

      expect(linesPoint(pointer({ x: 9.9, y: 0.1 }, { x: 10.1, y: 0.1 }), event())).toEqual(B);
      expect(linesPoint(pointer({ x: 5, y: 3 }, { x: 5, y: 3 }), event())).toEqual({ x: 5, y: 3 });
    });
  });

  describe('drawing', () => {
    it('collects points and drops them on cancel', () => {
      draw(A, B);
      expect(useLinesDraft.getState().points).toEqual([A, B]);

      linesCancel();
      expect(useLinesDraft.getState().points).toEqual([]);
    });

    it('makes nothing from fewer than two distinct points, but clears the draft', () => {
      const g = gesture();
      draw(A, A);

      linesFinish(g);

      expect(plan().paths ?? []).toHaveLength(0);
      expect(useLinesDraft.getState().points).toEqual([]);
      expect(g.begin).not.toHaveBeenCalled();
    });

    it('finishes a road as one path inside one gesture', () => {
      const g = gesture();
      useLinesUi.getState().pickPath('road_gravel');
      draw(A, B);

      linesFinish(g);

      expect(plan().paths).toHaveLength(1);
      expect(plan().paths?.[0]).toMatchObject({ kind: 'gravel', points: [A, B], width: 3 });
      expect(g.begin).toHaveBeenCalledTimes(1);
      expect(g.end).toHaveBeenCalledTimes(1);
    });

    it('makes the path smooth when the panel says so', () => {
      useLinesUi.getState().setSmooth(true);
      draw(A, B);

      linesFinish(gesture());

      expect(plan().paths?.[0]?.smooth).toBe(true);
    });

    it('finishes a fence as a chain of walls, selects the first one and returns to Select', () => {
      useLinesUi.getState().pickFence('fence_picket');
      useStore.getState().setView('plan');
      useStore.getState().setTool('lines');
      draw(A, B, { x: 10, y: 6 });

      linesFinish(gesture());

      const { walls } = plan();
      expect(walls).toHaveLength(2);
      expect(walls.every((w) => w.style === 'fence_picket')).toBe(true);
      expect(useStore.getState().tool).toBe('select');
      expect(useStore.getState().sel).toEqual({ type: 'wall', id: walls[0].id });
    });

    it('finishes a lamp line as lamps along it and returns to Select', () => {
      useLinesUi.getState().pickLight('light_street');
      useStore.getState().setView('plan');
      useStore.getState().setTool('lines');
      draw(A, B);

      linesFinish(gesture());

      expect(plan().items.length).toBeGreaterThanOrEqual(2);
      expect(plan().items.every((i) => i.kind === 'gd_street_classic')).toBe(true);
      expect(useStore.getState().tool).toBe('select');
    });
  });
});
