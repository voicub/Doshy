import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { entriesOf, pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import {
  CLICK_PX,
  apply,
  beginAt,
  finish,
} from '@/features/plan-editor/presentation/edit/controller-gesture.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { makeCtx, pointer, stubBrowser } from './controller.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const sofa = (overrides = {}) =>
  makeItem({ id: 'a', kind: 'ektorp', x: 0, y: 0, w: 2, d: 1, h: 0.8, ...overrides });

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useEditUi.setState(useEditUi.getInitialState(), true);
  pickIndex.entries = entriesOf(plan, undefined, false);
}

describe('furniture gestures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stubBrowser();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('beginAt', () => {
    it('grabs the piece under the pointer, selects it and opens one edit', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();

      expect(beginAt(c, pointer(0.2, 0.1))).toBe(true);

      expect(c.active).toMatchObject({ mode: 'move', id: 'a', started: false, changed: false });
      expect(get().sel).toEqual({ type: 'item', id: 'a' });
      expect(get().gesture).toBe(true);
    });

    it('does nothing on bare floor: the press is a click', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();

      expect(beginAt(c, pointer(3, 3))).toBe(false);

      expect(c.active).toBeNull();
      expect(get().gesture).toBe(false);
    });

    it('does not grab a locked piece', () => {
      load(makePlan({ items: [sofa({ locked: true })] }));
      expect(beginAt(makeCtx(), pointer(0, 0))).toBe(false);
    });

    it('takes the grab offset so the piece does not jump to the pointer', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0.5, 0.2));
      expect(c.active).toMatchObject({
        mode: 'move',
        off: { x: expect.closeTo(-0.5, 1), y: expect.closeTo(-0.2, 1) },
      });
    });
  });

  describe('dragging a piece', () => {
    it('stays a click until the pointer travels the click distance', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 0));

      apply(c, pointer(CLICK_PX / 200, 0));

      expect(c.active?.started).toBe(false);
      expect(get().plan.items[0].x).toBe(0);
      expect(useEditUi.getState().gesture).toBeNull();
    });

    it('moves the piece with the pointer on the 5 cm grid, as one undo step', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 0));

      apply(c, pointer(1.234, 0.5));
      apply(c, pointer(2.01, 1));
      finish(c, false);

      expect(get().plan.items[0]).toMatchObject({ x: 2, y: 1 });
      expect(get().past).toHaveLength(1);
      expect(c.active).toBeNull();
      expect(get().gesture).toBe(false);
      expect(useEditUi.getState().gesture).toBeNull();
    });

    it('Shift snaps to 1 cm and Alt moves freely', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 0));

      apply(c, pointer(1.234, 0.5, { shiftKey: true }));
      expect(get().plan.items[0].x).toBe(1.23);
      apply(c, pointer(1.2345, 0.5, { altKey: true }));
      expect(get().plan.items[0].x).toBeCloseTo(1.2345, 3);
      finish(c, false);
    });

    it('cancelling (Escape) takes the whole move back', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 0));
      apply(c, pointer(2, 2));
      expect(get().plan.items[0].x).toBe(2);

      finish(c, true);

      expect(get().plan.items[0]).toMatchObject({ x: 0, y: 0 });
      expect(get().past).toHaveLength(0);
    });

    it('cancelling a press that moved nothing leaves no undo step', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 0));
      finish(c, true);
      expect(get().past).toHaveLength(0);
      expect(get().plan.items[0].x).toBe(0);
    });

    it('a piece cannot be dragged through a wall: it stops against it and the gesture is blocked', () => {
      const wall = makeWall({ a: { x: -4, y: 0 }, b: { x: 4, y: 0 } });
      load(makePlan({ walls: [wall], items: [sofa({ y: 2 })] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 2));

      apply(c, pointer(0, 0));

      expect(useEditUi.getState().gesture).toMatchObject({ id: 'a', mode: 'move', blocked: true });
      expect(get().plan.items[0].y).toBeGreaterThan(0.5);
      finish(c, false);
    });

    it('shows the clear distance to the walls around the piece while it moves', () => {
      const wall = makeWall({ a: { x: -4, y: 0 }, b: { x: 4, y: 0 } });
      load(makePlan({ walls: [wall], items: [sofa({ y: 2 })] }));
      const c = makeCtx();
      beginAt(c, pointer(0, 2));

      apply(c, pointer(0, 2.5));

      expect(useEditUi.getState().clearance?.n).toBeGreaterThan(0);
      finish(c, false);
      expect(useEditUi.getState().clearance).toBeNull();
    });

    it('is a no-op when no gesture is running', () => {
      load(makePlan({ items: [sofa()] }));
      const c = makeCtx();
      apply(c, pointer(3, 3));
      expect(get().plan.items[0].x).toBe(0);
    });
  });

  describe('finish', () => {
    it('gives the camera controls back and clears the cursor', () => {
      load(makePlan({ items: [sofa()] }));
      const controls = { enabled: true };
      const c = makeCtx(true, controls);
      beginAt(c, pointer(0, 0));
      expect(controls.enabled).toBe(false);

      finish(c, false);

      expect(controls.enabled).toBe(true);
      expect(c.el.style.cursor).toBe('');
    });

    it('is safe to call with nothing to finish', () => {
      load(makePlan());
      expect(() => finish(makeCtx(), true)).not.toThrow();
    });
  });
});
