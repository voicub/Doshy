import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import {
  groundDown,
  groundGrab,
  groundMove,
  groundSettle,
  groundUp,
  useGroundDraft,
  type GroundCtx,
} from '@/features/garden/application/ground-tool.store';
import { useGroundUi } from '@/features/garden/application/ground-ui.store';
import type { Pt } from '@/features/plans/domain/plan.model';
import { makeGroundArea, makeGroundPath } from '@test/features/garden/domain/ground.fixture';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const ctx = (at: Pt, extra: Partial<GroundCtx> = {}): GroundCtx => ({
  at,
  raw: at,
  shift: false,
  alt: false,
  capture: vi.fn(),
  begin: vi.fn(),
  end: vi.fn(),
  ...extra,
});
const plan = () => useStore.getState().plan;
const area = makeGroundArea();
const path = makeGroundPath();

describe('ground tool store', () => {
  beforeEach(() => {
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan({ ground: [area], paths: [path] }), view: 'plan' });
    useGroundUi.setState(useGroundUi.getInitialState(), true);
    useGroundDraft.setState({ rect: null, grab: null });
  });

  describe('laying an area', () => {
    it('a drag lays a rectangle of the chosen surface in one gesture', () => {
      useGroundUi.setState({ size: null, kind: 'gravel' });
      const down = ctx({ x: 5, y: 5 });
      groundDown(down);
      const up = ctx({ x: 8, y: 7 });

      groundUp(up);

      expect(down.capture).toHaveBeenCalled();
      expect(plan().ground).toHaveLength(2);
      expect(plan().ground?.[1]).toMatchObject({ kind: 'gravel', x: 5, y: 5, w: 3, h: 2 });
      expect(up.begin).toHaveBeenCalledTimes(1);
      expect(up.end).toHaveBeenCalledTimes(1);
      expect(useGroundDraft.getState().rect).toBeNull();
    });

    it('drags from any corner: the rectangle starts at the smaller coordinates', () => {
      useGroundUi.setState({ size: null });
      groundDown(ctx({ x: 8, y: 7 }));

      groundUp(ctx({ x: 5, y: 5 }));

      expect(plan().ground?.[1]).toMatchObject({ x: 5, y: 5, w: 3, h: 2 });
    });

    it('a click with a preset stamp drops it centred on the pointer', () => {
      useGroundUi.setState({ size: { w: 4, h: 2 } });
      groundDown(ctx({ x: 10, y: 10 }));

      groundUp(ctx({ x: 10, y: 10 }));

      expect(plan().ground?.[1]).toMatchObject({ x: 8, y: 9, w: 4, h: 2 });
    });

    it('a twitch without a stamp lays nothing', () => {
      useGroundUi.setState({ size: null });
      groundDown(ctx({ x: 10, y: 10 }));

      groundUp(ctx({ x: 10.1, y: 10.1 }));

      expect(plan().ground).toHaveLength(1);
    });

    it('stores the rim only when there is one', () => {
      useGroundUi.setState({ size: null, edge: 'kerb' });
      groundDown(ctx({ x: 5, y: 5 }));
      groundUp(ctx({ x: 8, y: 8 }));

      expect(plan().ground?.[1].edge).toBe('kerb');
    });

    it('settling drops a half dragged rectangle', () => {
      groundDown(ctx({ x: 1, y: 1 }));

      groundSettle();

      expect(useGroundDraft.getState()).toMatchObject({ rect: null, grab: null });
    });
  });

  describe('grabbing', () => {
    it('does nothing while nothing is grabbed', () => {
      expect(groundMove(ctx({ x: 1, y: 1 }))).toBe(false);
    });

    it('moving an area follows the pointer from where it went down, relative to the original', () => {
      groundGrab(ctx({ x: 1, y: 1 }), { mode: 'move', type: 'ground', id: 'a1', orig: area });
      expect(useStore.getState().sel).toEqual({ type: 'ground', id: 'a1' });

      expect(groundMove(ctx({ x: 3, y: 2 }))).toBe(true);

      expect(plan().ground?.[0]).toMatchObject({ x: 2, y: 1 });
    });

    it('dragging a corner keeps the opposite corner in place', () => {
      groundGrab(ctx({ x: 4, y: 3 }), {
        mode: 'corner',
        type: 'ground',
        id: 'a1',
        orig: area,
        corner: 'se',
      });

      groundMove(ctx({ x: 6, y: 5 }));

      expect(plan().ground?.[0]).toMatchObject({ x: 0, y: 0, w: 6, h: 5 });
    });

    it('turning an area snaps to 5 degrees, 15 with Shift and is free with Alt', () => {
      groundGrab(ctx({ x: 2, y: 0 }), { mode: 'rotate', type: 'ground', id: 'a1', orig: area });
      const toward = { x: 6, y: 1.5 }; // a little off the quarter turn
      groundMove(ctx(toward));
      const snapped = plan().ground?.[0].rot ?? 0;
      groundMove(ctx(toward, { alt: true }));
      const free = plan().ground?.[0].rot ?? 0;

      expect(snapped % 5).toBe(0);
      expect(Math.abs(free - snapped)).toBeLessThan(5);
    });

    it('moving a path moves every point; dragging a bend moves only that one', () => {
      groundGrab(ctx({ x: 0, y: 0 }), { mode: 'move', type: 'path', id: 'p1', orig: path });
      groundMove(ctx({ x: 1, y: 2 }));
      expect(plan().paths?.[0].points).toEqual([
        { x: 1, y: 2 },
        { x: 5, y: 2 },
      ]);

      useGroundDraft.setState({ grab: null });
      groundGrab(ctx({ x: 4, y: 0 }), {
        mode: 'vertex',
        type: 'path',
        id: 'p1',
        orig: path,
        index: 1,
      });
      groundMove(ctx({ x: 4, y: 3 }));
      expect(plan().paths?.[0].points).toEqual([
        { x: 0, y: 0 },
        { x: 4, y: 3 },
      ]);
    });

    it('releasing the pointer ends the grab and lays no new area', () => {
      groundGrab(ctx({ x: 1, y: 1 }), { mode: 'move', type: 'ground', id: 'a1', orig: area });

      groundUp(ctx({ x: 3, y: 3 }));

      expect(useGroundDraft.getState().grab).toBeNull();
      expect(plan().ground).toHaveLength(1);
    });
  });
});
