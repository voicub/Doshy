import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useInsets } from '@/features/plan-editor/application/inset.store';
import { pickBridge } from '@/features/plan-editor/domain/pick-bridge.utils';
import {
  installTouchPlacement,
  place,
  showSnap,
  updateGhost,
} from '@/features/plan-editor/presentation/edit/controller-place.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { makeCtx, pointer, stubBrowser } from './controller.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const ui = () => useEditUi.getState();

function load(plan: Plan = makePlan()) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useEditUi.setState(useEditUi.getInitialState(), true);
  useInsets.setState(useInsets.getInitialState(), true);
}

describe('placing from the catalog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stubBrowser();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('updateGhost', () => {
    it('shows the piece where it would land, on the 5 cm grid', () => {
      load();
      const g = updateGhost(makeCtx(), pointer(1.02, 2.51), 'ektorp');
      expect(g).toMatchObject({ kind: 'ektorp', x: 1, y: 2.5, rot: 0, blocked: false });
      expect(ui().ghost).toEqual(g);
      expect(ui().cursor).toEqual({ x: 1, y: 2.5 });
    });

    it('turns the ghost by the rotation the next piece gets', () => {
      load();
      ui().set({ placeRot: 90 });
      expect(updateGhost(makeCtx(), pointer(1, 1), 'ektorp')?.rot).toBe(90);
    });

    it('clears the ghost when there is nothing to place', () => {
      load();
      updateGhost(makeCtx(), pointer(1, 1), 'ektorp');
      expect(updateGhost(makeCtx(), pointer(1, 1), null)).toBeNull();
      expect(ui().ghost).toBeNull();
    });

    it('marks the ghost blocked when the cursor sits inside a wall', () => {
      load(makePlan({ walls: [makeWall({ a: { x: -4, y: 0 }, b: { x: 4, y: 0 } })] }));
      expect(updateGhost(makeCtx(), pointer(0, 0), 'ektorp')?.blocked).toBe(true);
    });

    it('ignores an unknown kind', () => {
      load();
      expect(updateGhost(makeCtx(), pointer(1, 1), 'no-such-kind')).toBeNull();
    });
  });

  describe('place', () => {
    it('puts the piece down as one undo step and remembers the kind', () => {
      load();
      place(makeCtx(), 'ektorp', false, pointer(1, 1));
      expect(get().plan.items).toHaveLength(1);
      expect(get().plan.items[0]).toMatchObject({ kind: 'ektorp', x: 1, y: 1 });
      expect(get().past).toHaveLength(1);
      expect(ui().recent).toEqual(['ektorp']);
      expect(ui().ghost).toBeNull();
    });

    it('keeps the add tool armed with Shift, to place another', () => {
      load();
      place(makeCtx(), 'ektorp', true, pointer(1, 1));
      expect(get().tool).toBe('add:ektorp');
    });

    it('lets go of the tool otherwise', () => {
      load();
      get().setTool('add:ektorp');
      place(makeCtx(), 'ektorp', false, pointer(1, 1));
      expect(get().tool).toBe('select');
    });

    it('carries the rotation of the ghost to the placed piece', () => {
      load();
      ui().set({ placeRot: 90 });
      place(makeCtx(), 'ektorp', false, pointer(1, 1));
      expect(get().plan.items[0].rot).toBe(90);
    });

    it('places nothing for an unknown kind', () => {
      load();
      place(makeCtx(), 'no-such-kind', false, pointer(1, 1));
      expect(get().plan.items).toHaveLength(0);
    });
  });

  describe('showSnap', () => {
    const item = makeItem({ id: 'a' });
    const guides = [
      { a: [0, 0, 0] as [number, number, number], b: [1, 0, 0] as [number, number, number] },
    ];

    it('shows the guides and tag with the floor height of the piece', () => {
      load(makePlan({ items: [item] }));
      showSnap({ label: 'flush', guides }, item);
      expect(ui().snap).toEqual({ label: 'flush', guides, lv: 0 });
    });

    it('clears them when there is none, without setting anything when already clear', () => {
      load(makePlan({ items: [item] }));
      showSnap({ label: 'flush', guides }, item);
      showSnap(null, item);
      expect(ui().snap).toBeNull();
      const before = useEditUi.getState();
      showSnap(null, item);
      expect(useEditUi.getState()).toBe(before);
    });
  });

  describe('touch placement', () => {
    it('arms the ghost in the middle of the visible canvas when a kind is picked on a touch screen', () => {
      load();
      stubBrowser(true);
      const unsub = installTouchPlacement(makeCtx());

      get().setTool('add:ektorp');

      expect(ui().ghost).toMatchObject({ kind: 'ektorp', x: 0, y: 0 });
      unsub();
    });

    it('uses the part of the canvas the panels leave free', () => {
      load();
      stubBrowser(true);
      useInsets.getState().setFree({ x0: 500, y0: 0, x1: 1000, y1: 1000 }); // a panel covers the left half
      const unsub = installTouchPlacement(makeCtx());

      get().setTool('add:ektorp');

      expect(ui().ghost?.x).toBe(2.5);
      unsub();
    });

    it('does not arm a ghost for a mouse', () => {
      load();
      const unsub = installTouchPlacement(makeCtx());
      get().setTool('add:ektorp');
      expect(ui().ghost).toBeNull();
      unsub();
    });

    it('the placement bar confirms: the piece lands where the ghost stands', () => {
      load();
      stubBrowser(true);
      const unsub = installTouchPlacement(makeCtx());
      get().setTool('add:ektorp');
      ui().set({
        ghost: { ...(ui().ghost ?? { kind: 'ektorp', rot: 0, blocked: false }), x: 3, y: 1 },
      });

      pickBridge.confirmPlace?.();

      expect(get().plan.items[0]).toMatchObject({ kind: 'ektorp', x: 3, y: 1 });
      expect(get().tool).toBe('select');
      unsub();
    });

    it('confirming with no ghost for the armed kind does nothing', () => {
      load();
      const unsub = installTouchPlacement(makeCtx());
      pickBridge.confirmPlace?.();
      expect(get().plan.items).toHaveLength(0);
      unsub();
    });

    it('stops watching the tool once torn down', () => {
      load();
      stubBrowser(true);
      const unsub = installTouchPlacement(makeCtx());
      unsub();
      get().setTool('add:ektorp');
      expect(ui().ghost).toBeNull();
    });
  });
});
