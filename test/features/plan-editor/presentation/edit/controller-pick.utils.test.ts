import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { entriesOf, pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import {
  cancelLong,
  clickPressed,
  clickSelect,
  cycleHere,
  hideTip,
  scheduleHover,
  tabSelect,
} from '@/features/plan-editor/presentation/edit/controller-pick.utils';
import { beginAt } from '@/features/plan-editor/presentation/edit/controller-gesture.utils';
import type { Ctx } from '@/features/plan-editor/presentation/edit/controller-ctx.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { makeCtx, pointer, stubBrowser } from './controller.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const ui = () => useEditUi.getState();
const piece = (id: string, overrides = {}) =>
  makeItem({ id, kind: 'ektorp', x: 0, y: 0, w: 2, d: 1, h: 0.8, ...overrides });
const key = (shiftKey = false) => ({ shiftKey }) as KeyboardEvent;

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' });
  useEditUi.setState(useEditUi.getInitialState(), true);
  pickIndex.entries = entriesOf(plan, undefined, false);
}

describe('selecting by pointer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stubBrowser();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('clickSelect', () => {
    it('selects the piece under the click', () => {
      load(makePlan({ items: [piece('a')] }));
      clickSelect(makeCtx(), pointer(0, 0), false);
      expect(get().sel).toEqual({ type: 'item', id: 'a' });
    });

    it('clears the selection on bare floor', () => {
      load(makePlan({ items: [piece('a')] }));
      get().select({ type: 'item', id: 'a' });
      clickSelect(makeCtx(), pointer(3, 3), false);
      expect(get().sel).toBeNull();
    });

    it('clicking the same spot again steps to the piece behind and names the step', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      const c = makeCtx();
      clickSelect(c, pointer(0, 0), false);
      const first = get().sel?.id;
      clickSelect(c, pointer(0, 0), false);
      const second = get().sel?.id;
      expect(second).not.toBe(first);
      expect(ui().cycle).toMatchObject({ n: 1, text: expect.stringMatching(/^2 of 2: /) });
    });

    it('Alt opens the "what is here" list instead of selecting', () => {
      load(makePlan({ items: [piece('a')] }));
      clickSelect(makeCtx(), pointer(0.5, 0.2), true);
      expect(ui().chooser).toMatchObject({
        x: 100 * 0.5 + 500,
        y: 100 * 0.2 + 500,
        picks: [{ type: 'item', id: 'a' }],
      });
      expect(get().sel).toBeNull();
    });

    it('a press on the piece already selected keeps it, and the next click steps on from it', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      get().select({ type: 'item', id: 'table' });
      const c = makeCtx();

      clickSelect(c, pointer(0, 0), false, true);

      expect(get().sel).toEqual({ type: 'item', id: 'table' });
      expect(c.cycle?.index).toBeGreaterThanOrEqual(0);
    });
  });

  describe('clickPressed', () => {
    // A lamp stands at the origin and a wardrobe two metres to the right. Selecting the lamp opens the inspector, which shifts the picture, so the same screen spot then lies over the wardrobe.
    const lampAndWardrobe = () =>
      load(
        makePlan({
          items: [
            piece('lamp', { w: 0.35, d: 0.35, h: 1.6 }),
            piece('wardrobe', { x: 2, w: 1.75, d: 0.6, h: 2.5 }),
          ],
        }),
      );
    const shiftPicture = (c: Ctx, metres: number) => {
      const cam = c.get().camera;
      cam.position.x += metres;
      cam.updateMatrixWorld(true);
    };

    it('a click keeps the piece the press selected when the picture shifts before the button comes up', () => {
      lampAndWardrobe();
      const c = makeCtx();
      expect(beginAt(c, pointer(0, 0))).toBe(true);
      expect(get().sel?.id).toBe('lamp');
      shiftPicture(c, 2);

      if (c.active?.mode !== 'move') throw new Error('the press did not start a move');
      clickPressed(c, c.active, pointer(0, 0));

      expect(get().sel?.id).toBe('lamp');
    });

    it('a plain re-rank under the shifted picture would have picked the wardrobe (the picture really moved)', () => {
      lampAndWardrobe();
      const c = makeCtx();
      shiftPicture(c, 2);
      clickSelect(c, pointer(0, 0), false);
      expect(get().sel?.id).toBe('wardrobe');
    });

    it('a press with Shift, Ctrl or Cmd (or Select several) still toggles the pressed piece', () => {
      lampAndWardrobe();
      const c = makeCtx();
      beginAt(c, pointer(0, 0, { shiftKey: true }));
      shiftPicture(c, 2);
      if (c.active?.mode !== 'move') throw new Error('the press did not start a move');
      clickPressed(c, c.active, pointer(0, 0, { shiftKey: true }));
      expect(get().sel?.id).toBe('lamp');
    });
  });

  describe('tabSelect', () => {
    const three = makePlan({
      items: [piece('a', { x: -3 }), piece('b', { x: 0 }), piece('c', { x: 3 })],
    });

    it('goes to the next piece, and to the previous one with Shift', () => {
      load(three);
      get().select({ type: 'item', id: 'b' });
      const c = makeCtx();
      expect(tabSelect(c, key())).toBe(true);
      expect(get().sel?.id).toBe('c');
      expect(tabSelect(c, key(true))).toBe(true);
      expect(get().sel?.id).toBe('b');
    });

    it('does nothing without a selected piece', () => {
      load(three);
      expect(tabSelect(makeCtx(), key())).toBe(false);
    });

    it('does nothing while a gesture runs or a kind is being placed', () => {
      load(three);
      get().select({ type: 'item', id: 'b' });
      const c = makeCtx();
      get().setTool('add:ektorp');
      expect(tabSelect(c, key())).toBe(false);
    });

    it('stays inside the room of the selected piece', () => {
      load(
        makePlan({
          rooms: [makeRoom({ id: 'r', x: -4, y: -2, w: 5, h: 4 })],
          items: [piece('a', { x: -3 }), piece('b', { x: 0 }), piece('out', { x: 6 })],
        }),
      );
      get().select({ type: 'item', id: 'b' });
      tabSelect(makeCtx(), key());
      expect(get().sel?.id).toBe('a');
    });
  });

  describe('cycleHere', () => {
    it('says so when nothing else is under the last press', () => {
      load(makePlan({ items: [piece('a')] }));
      get().select({ type: 'item', id: 'a' });
      ui().set({ lastPress: { x: 500, y: 500 } });
      cycleHere(makeCtx());
      expect(ui().cycle).toMatchObject({ text: 'Nothing else here' });
      expect(get().sel?.id).toBe('a');
    });

    it('selects the next piece under the last press, wrapping', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      get().select({ type: 'item', id: 'table' });
      ui().set({ lastPress: { x: 500, y: 500 } });
      cycleHere(makeCtx());
      expect(get().sel?.id).toBe('book');
      expect(ui().cycle?.text).toMatch(/^\d of 2: /);
    });

    it('does nothing in the Home Assistant view or without a selected piece', () => {
      load(makePlan({ items: [piece('a')] }));
      cycleHere(makeCtx());
      get().select({ type: 'item', id: 'a' });
      cycleHere(makeCtx(false));
      expect(ui().cycle).toBeNull();
    });
  });

  describe('hover', () => {
    it('lights up what a click would select and shows the grab cursor', () => {
      load(makePlan({ items: [piece('a')] }));
      const c = makeCtx();
      Object.assign(c.ptr, { ...pointer(0, 0), pointerType: 'mouse', inside: true });

      scheduleHover(c);

      expect(ui().hover).toEqual({ type: 'item', id: 'a' });
      expect(ui().hoverMore).toBe(0);
      expect(c.el.style.cursor).toBe('grab');
      expect(ui().cursor?.x).toBeCloseTo(0, 6);
      expect(ui().cursor?.y).toBeCloseTo(0, 6);
    });

    it('names the piece in a tip once the pointer rests on it, and not on touch', () => {
      load(makePlan({ items: [piece('a')] }));
      const c = makeCtx();
      Object.assign(c.ptr, { ...pointer(0, 0), pointerType: 'mouse', inside: true });
      scheduleHover(c);
      expect(ui().tip).toBeNull();
      vi.advanceTimersByTime(300);
      expect(ui().tip?.text).toBeTruthy();

      hideTip(c);
      expect(ui().tip).toBeNull();
      Object.assign(c.ptr, { pointerType: 'touch' });
      scheduleHover(c);
      vi.advanceTimersByTime(300);
      expect(ui().tip).toBeNull();
    });

    it('counts the pieces behind the best one', () => {
      load(
        makePlan({
          items: [
            piece('table', { h: 0.75 }),
            piece('book', { w: 0.3, d: 0.2, h: 0.04, elev: 0.75 }),
          ],
        }),
      );
      const c = makeCtx();
      Object.assign(c.ptr, { ...pointer(0, 0), pointerType: 'mouse', inside: true });
      scheduleHover(c);
      expect(ui().hoverMore).toBe(1);
    });

    it('clears the hover over bare floor', () => {
      load(makePlan({ items: [piece('a')] }));
      ui().set({ hover: { type: 'item', id: 'a' } });
      const c = makeCtx();
      Object.assign(c.ptr, { ...pointer(3, 3), pointerType: 'mouse', inside: true });
      scheduleHover(c);
      expect(ui().hover).toBeNull();
      expect(c.el.style.cursor).toBe('');
    });

    it('computes once per frame however many moves arrive', () => {
      load(makePlan({ items: [piece('a')] }));
      const queue: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => queue.push(fn));
      const c = makeCtx();
      Object.assign(c.ptr, { ...pointer(0, 0), inside: true });
      scheduleHover(c);
      scheduleHover(c);
      scheduleHover(c);
      expect(queue).toHaveLength(1);
    });
  });

  it('cancelling a long press forgets it', () => {
    load(makePlan());
    const c = makeCtx();
    c.lp = { x: 1, y: 1, timer: 1 };
    cancelLong(c);
    expect(c.lp).toBeNull();
  });
});
