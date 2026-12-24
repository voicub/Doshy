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
import {
  selectedIds,
  setAdding,
  setSelection,
  toggleInSelection,
  useMultiSel,
} from '@/features/plan-editor/application/multi-select.store';
import { Vector3 } from 'three';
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

describe('furniture gestures with several pieces', () => {
  const mod = { shiftKey: true };
  const row = () =>
    makePlan({
      items: [sofa({ id: 'a', x: 0 }), sofa({ id: 'b', x: 3 }), sofa({ id: 'c', x: 6 })],
    });
  const loadRow = (plan: Plan = row()) => {
    load(plan);
    useMultiSel.setState({ ids: [], adding: false, marquee: null, asking: false });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    stubBrowser();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a Shift press on a piece does not change the selection by itself: a click adds it', () => {
    loadRow();
    setSelection(['a']);
    const c = makeCtx();
    beginAt(c, pointer(3, 0, mod));
    expect(selectedIds()).toEqual(['a']);
    expect(c.active).toMatchObject({ mode: 'move', id: 'b', mod: true, wasSelected: false });
    toggleInSelection('b'); // what the click on release does
    expect(selectedIds()).toEqual(['a', 'b']);
    finish(c, false);
  });

  it('dragging a selected piece moves the whole selection by the same distance, as one undo step', () => {
    loadRow();
    setSelection(['a', 'b']);
    const c = makeCtx();
    beginAt(c, pointer(0, 0));
    expect(c.active).toMatchObject({ also: ['b'] });
    apply(c, pointer(1, 0.5));
    apply(c, pointer(2, 1));
    finish(c, false);
    const at = (id: string) => get().plan.items.find((i) => i.id === id)!;
    expect(at('a')).toMatchObject({ x: 2, y: 1 });
    expect(at('b')).toMatchObject({ x: 5, y: 1 });
    expect(at('c')).toMatchObject({ x: 6, y: 0 });
    expect(get().past).toHaveLength(1);
  });

  it('pressing a piece of a group selects the whole group and drags it all', () => {
    loadRow(
      makePlan({
        items: [
          sofa({ id: 'a', x: 0, group: 'g' }),
          sofa({ id: 'b', x: 3, group: 'g' }),
          sofa({ id: 'c', x: 6 }),
        ],
      }),
    );
    const c = makeCtx();
    beginAt(c, pointer(3, 0));
    expect([...selectedIds()].sort()).toEqual(['a', 'b']);
    apply(c, pointer(3, 2));
    apply(c, pointer(3, 3));
    finish(c, false);
    const ys = get().plan.items.map((i) => i.y);
    expect(ys).toEqual([3, 3, 0]);
  });

  it('a locked piece in the selection stays where it is while the rest move', () => {
    loadRow(
      makePlan({
        items: [sofa({ id: 'a', x: 0 }), sofa({ id: 'b', x: 3, locked: true })],
      }),
    );
    setSelection(['a', 'b']);
    const c = makeCtx();
    beginAt(c, pointer(0, 0));
    apply(c, pointer(0, 1));
    apply(c, pointer(0, 2));
    finish(c, false);
    expect(get().plan.items.map((i) => i.y)).toEqual([2, 0]);
  });

  it('Shift-dragging a piece that is not selected selects it and then drags it alone', () => {
    loadRow();
    setSelection(['a']);
    const c = makeCtx();
    beginAt(c, pointer(3, 0, mod));
    apply(c, pointer(3, 1, mod));
    apply(c, pointer(3, 2, mod));
    finish(c, false);
    expect(selectedIds()).toEqual(['b']);
    expect(get().plan.items.map((i) => i.y)).toEqual([0, 2, 0]);
  });

  it('Shift on a cabinet module is a click until it is dragged: no copy is made by the press itself', () => {
    loadRow(
      makePlan({ items: [sofa({ id: 'a', kind: 'eket_open_35', w: 0.35, d: 0.35, h: 0.35 })] }),
    );
    const c = makeCtx();
    beginAt(c, pointer(0, 0, mod));
    finish(c, false);
    expect(get().plan.items).toHaveLength(1);
  });

  it('Shift-dragging a cabinet module still leaves the original and drags a copy', () => {
    loadRow(
      makePlan({ items: [sofa({ id: 'a', kind: 'eket_open_35', w: 0.35, d: 0.35, h: 0.35 })] }),
    );
    const c = makeCtx();
    beginAt(c, pointer(0, 0, mod));
    apply(c, pointer(1, 0, mod));
    apply(c, pointer(2, 0, mod));
    finish(c, false);
    expect(get().plan.items).toHaveLength(2);
    expect(get().plan.items.find((i) => i.id === 'a')?.x).toBe(0);
  });

  it('"Select several" makes every press a modified press, with no key held', () => {
    loadRow();
    setAdding(true);
    const c = makeCtx();
    beginAt(c, pointer(3, 0));
    expect(c.active).toMatchObject({ mod: true });
    finish(c, false);
  });
});

describe('tilting with the arcs', () => {
  beforeEach(() => {
    useMultiSel.setState(useMultiSel.getInitialState(), true);
    vi.useFakeTimers();
    stubBrowser();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** An isometric view of the scene, and the pointer at a world point as that camera sees it. */
  function isoCtx() {
    const c = makeCtx();
    const cam = c.get().camera;
    cam.position.set(8, 6, 8);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0.5, 0);
    cam.updateMatrixWorld(true);
    const on = (p: [number, number, number], keys = {}) => {
      const v = new Vector3(...p).project(cam);
      return pointer(0, 0, keys, { clientX: 500 + v.x * 500, clientY: 500 - v.y * 500 });
    };
    return { c, on };
  }
  const chair = (over = {}) =>
    makeItem({ id: 'a', kind: 'of_chair_ergo_black', x: 0, y: 0, w: 0.6, d: 0.6, h: 1, ...over });
  const R = 0.74; // the arc's radius at this zoom: half the height plus the 24 px gap
  const onPitch = (deg: number): [number, number, number] => [
    0,
    R * Math.cos((deg * Math.PI) / 180),
    R * Math.sin((deg * Math.PI) / 180),
  ];

  it('dragging the pitch arc tips the piece, snapped to 15 degrees, as one undo step', () => {
    load(makePlan({ items: [chair()] }));
    useStore.setState({ sel: { type: 'item', id: 'a' } });
    const { c, on } = isoCtx();

    expect(beginAt(c, on(onPitch(40)))).toBe(true);
    expect(c.active).toMatchObject({ mode: 'tilt', axis: 'pitch' });
    apply(c, on(onPitch(55)));
    apply(c, on(onPitch(72)));
    finish(c, false);

    expect(get().plan.items[0].rx).toBe(30);
    expect('rz' in get().plan.items[0]).toBe(false);
    expect(get().past).toHaveLength(1);
  });

  it('Esc (cancel) puts the piece back upright', () => {
    load(makePlan({ items: [chair()] }));
    useStore.setState({ sel: { type: 'item', id: 'a' } });
    const { c, on } = isoCtx();
    beginAt(c, on(onPitch(40)));
    apply(c, on(onPitch(80)));
    expect(get().plan.items[0].rx).toBeGreaterThan(0);
    finish(c, true);
    expect(get().plan.items[0].rx).toBeUndefined();
  });

  it('a piece that cannot tilt has no arcs to grab', () => {
    load(makePlan({ items: [chair({ kind: 'ceiling_light' })] }));
    useStore.setState({ sel: { type: 'item', id: 'a' } });
    const { c, on } = isoCtx();
    beginAt(c, on(onPitch(40)));
    expect(c.active?.mode).not.toBe('tilt'); // the press lands on the piece itself: a plain move
  });

  it('a locked piece has no arcs either', () => {
    load(makePlan({ items: [chair({ locked: true })] }));
    useStore.setState({ sel: { type: 'item', id: 'a' } });
    const { c, on } = isoCtx();
    expect(beginAt(c, on(onPitch(40)))).toBe(false); // a locked piece is not even picked
  });
});
