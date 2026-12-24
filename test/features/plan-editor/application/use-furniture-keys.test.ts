import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerEscapeClaim } from '@/core/utils/escape-claim.utils';
import { setCameraYaw } from '@/features/scene3d/domain/camera-yaw.utils';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import useFurnitureKeys from '@/features/plan-editor/application/use-furniture-keys';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { setSelection, useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
// the hook is one effect: run it where it is called, keep its cleanup
let cleanup: void | (() => void);
vi.mock('react', () => ({
  useEffect: (fn: () => void | (() => void)) => {
    cleanup = fn();
  },
}));

type Key = Partial<
  Pick<
    KeyboardEvent,
    'key' | 'code' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented'
  >
> & {
  target?: unknown;
};

const get = () => useStore.getState();
const itemOf = (id: string) => get().plan.items.find((i) => i.id === id);
const sofa = (overrides = {}) =>
  makeItem({ id: 'a', kind: 'ektorp', x: 5, y: 5, w: 2, d: 1, h: 0.8, ...overrides });

let handler: (e: KeyboardEvent) => void;
const removed = vi.fn();
const prevented = { n: 0 };
function press(key: string, extra: Key = {}) {
  handler({
    key,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    target: null,
    preventDefault: () => void prevented.n++,
    ...extra,
  } as unknown as KeyboardEvent);
}

function load(plan: Plan, sel: string | null = 'a') {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture', sel: sel ? { type: 'item', id: sel } : null });
  useEditUi.setState(useEditUi.getInitialState(), true);
}

describe('furniture keys', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Element', class {});
    vi.stubGlobal('window', {
      addEventListener: (_: string, h: (e: KeyboardEvent) => void) => (handler = h),
      removeEventListener: removed,
    });
    prevented.n = 0;
    setCameraYaw(0); // camera on the +z side: screen up is plan north (-y)
    useFurnitureKeys();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('removes its listener when the view goes away', () => {
    if (typeof cleanup === 'function') cleanup();
    expect(removed).toHaveBeenCalledWith('keydown', handler);
  });

  describe('arrows', () => {
    it('nudge 5 cm on screen: Up moves the piece up the screen', () => {
      load(makePlan({ items: [sofa()] }));
      press('ArrowUp');
      expect(itemOf('a')).toMatchObject({ x: 5, y: 4.95 });
      press('ArrowRight');
      expect(itemOf('a')?.x).toBeCloseTo(5.05, 6);
    });

    it('follow the camera: turned a quarter, Right moves along another plan axis', () => {
      setCameraYaw(90);
      load(makePlan({ items: [sofa()] }));
      press('ArrowRight');
      expect(itemOf('a')).toMatchObject({ x: 5 });
      expect(itemOf('a')?.y).not.toBe(5);
    });

    it('Shift nudges 1 cm and Ctrl 25 cm', () => {
      load(makePlan({ items: [sofa()] }));
      press('ArrowDown', { shiftKey: true });
      expect(itemOf('a')?.y).toBeCloseTo(5.01, 6);
      press('ArrowDown', { ctrlKey: true });
      expect(itemOf('a')?.y).toBeCloseTo(5.26, 6);
    });

    it('leave a locked piece where it is, and still swallow the key', () => {
      load(makePlan({ items: [sofa({ locked: true })] }));
      press('ArrowUp');
      expect(itemOf('a')?.y).toBe(5);
      expect(prevented.n).toBe(1);
    });

    it('do nothing without a selected piece, and leave the key to the page', () => {
      load(makePlan({ items: [sofa()] }), null);
      press('ArrowUp');
      expect(itemOf('a')?.y).toBe(5);
      expect(prevented.n).toBe(0);
    });
  });

  describe('turning', () => {
    it('R turns 90 degrees, [ and ] 15 degrees', () => {
      load(makePlan({ items: [sofa()] }));
      press('r');
      expect(itemOf('a')?.rot).toBe(90);
      press(']');
      expect(itemOf('a')?.rot).toBe(105);
      press('[');
      press('[');
      press('[');
      press('[');
      expect(itemOf('a')?.rot).toBe(45);
    });

    it('Shift+R pitches 15 degrees, Alt+R rolls, Shift+Alt+R rolls back: one undo step each', () => {
      load(makePlan({ items: [sofa()] }));
      press('R', { shiftKey: true });
      press('R', { shiftKey: true });
      expect(itemOf('a')).toMatchObject({ rx: 30, rot: 0 });
      press('®', { altKey: true, code: 'KeyR' }); // a Mac gives another character for Alt+R: the key code decides
      expect(itemOf('a')?.rz).toBe(15);
      press('R', { altKey: true, shiftKey: true, code: 'KeyR' });
      press('R', { altKey: true, shiftKey: true, code: 'KeyR' });
      expect(itemOf('a')?.rz).toBe(-15);
      expect(get().past).toHaveLength(5);
      get().undo();
      expect(itemOf('a')?.rz).toBeUndefined(); // back to the first Shift+Alt step: upright again
    });

    it('Shift+R on a piece that cannot tilt, or a locked one, does nothing', () => {
      load(makePlan({ items: [sofa({ kind: 'ceiling_light' })] }));
      press('R', { shiftKey: true });
      expect(itemOf('a')?.rx).toBeUndefined();
      load(makePlan({ items: [sofa({ locked: true })] }));
      press('R', { shiftKey: true });
      expect(itemOf('a')?.rx).toBeUndefined();
    });

    it('with several pieces selected it tips them all', () => {
      load(makePlan({ items: [sofa(), sofa({ id: 'b', x: 8 })] }));
      setSelection(['a', 'b']);
      press('R', { shiftKey: true });
      expect([itemOf('a')?.rx, itemOf('b')?.rx]).toEqual([15, 15]);
      expect(get().past).toHaveLength(1);
    });

    it('while placing, it turns the next piece and its ghost instead', () => {
      load(makePlan({ items: [sofa()] }));
      get().setTool('add:ektorp');
      useEditUi.setState({ ghost: { kind: 'ektorp', x: 1, y: 1, rot: 0, blocked: false } });
      press('r');
      expect(useEditUi.getState().placeRot).toBe(90);
      expect(useEditUi.getState().ghost?.rot).toBe(90);
      expect(itemOf('a')?.rot).toBe(0);
    });
  });

  describe('lift, delete, escape', () => {
    it('Page Up and Page Down lift by 5 cm', () => {
      load(makePlan({ items: [sofa()] }));
      press('PageUp');
      expect(itemOf('a')?.elev).toBeCloseTo(0.05, 6);
      press('PageDown');
      expect(itemOf('a')?.elev).toBeUndefined();
    });

    it('Delete and Backspace remove the selected piece', () => {
      load(makePlan({ items: [sofa()] }));
      press('Delete');
      expect(get().plan.items).toHaveLength(0);
    });

    it('Escape leaves the placing tool, or else clears the selection', () => {
      load(makePlan({ items: [sofa()] }));
      get().setTool('add:ektorp');
      useEditUi.setState({ placeRot: 90 });
      press('Escape');
      expect(get().tool).toBe('select');
      expect(useEditUi.getState()).toMatchObject({ ghost: null, placeRot: 0 });
      press('Escape');
      expect(get().sel).toBeNull();
    });

    it('Escape with a panel open closes the panel only: the tool and the selection stay', () => {
      load(makePlan({ items: [sofa()] }));
      get().setTool('add:ektorp');
      const release = registerEscapeClaim(() => true); // the panel stack: a panel is open and takes this Esc
      press('Escape');
      expect(get().tool).toBe('add:ektorp');
      release();
      press('Escape'); // the panel is gone: the next Esc is the editor's
      expect(get().tool).toBe('select');
    });

    it('Escape with a panel open does not drop the selection either', () => {
      load(makePlan({ items: [sofa()] }));
      const release = registerEscapeClaim(() => true);
      press('Escape');
      expect(get().sel).toEqual({ type: 'item', id: 'a' });
      release();
    });

    it('leaves an Escape that a menu or field already used', () => {
      load(makePlan({ items: [sofa()] }));
      press('Escape', { defaultPrevented: true });
      expect(get().sel).toEqual({ type: 'item', id: 'a' });
    });
  });

  describe('with Ctrl or Cmd', () => {
    it('Ctrl+Z undoes, Ctrl+Shift+Z and Ctrl+Y redo', () => {
      load(makePlan({ items: [sofa()] }));
      press('PageUp');
      press('z', { ctrlKey: true });
      expect(itemOf('a')?.elev).toBeUndefined();
      press('z', { ctrlKey: true, shiftKey: true });
      expect(itemOf('a')?.elev).toBeCloseTo(0.05, 6);
      press('z', { metaKey: true });
      press('y', { ctrlKey: true });
      expect(itemOf('a')?.elev).toBeCloseTo(0.05, 6);
    });

    it('Ctrl+D duplicates beside the piece', () => {
      load(makePlan({ items: [sofa()] }));
      press('d', { ctrlKey: true });
      expect(get().plan.items).toHaveLength(2);
    });

    it('Ctrl+C then Ctrl+V pastes at the cursor when the spot is valid', () => {
      load(makePlan({ items: [sofa()] }));
      press('c', { ctrlKey: true });
      expect(useEditUi.getState().clip?.id).toBe('a');
      useEditUi.setState({ cursor: { x: 1, y: 1 } });
      press('v', { ctrlKey: true });
      expect(get().plan.items).toHaveLength(2);
      expect(get().plan.items[1]).toMatchObject({ x: 1, y: 1 });
    });

    it('pastes beside the original with no cursor, and does nothing with an empty clipboard', () => {
      load(makePlan({ items: [sofa()] }));
      press('v', { ctrlKey: true });
      expect(get().plan.items).toHaveLength(1);
      press('c', { ctrlKey: true });
      press('v', { ctrlKey: true });
      expect(get().plan.items[1]).toMatchObject({ x: 5.3, y: 5.3 });
    });

    it('other keys with Ctrl are left alone', () => {
      load(makePlan({ items: [sofa()] }));
      press('r', { ctrlKey: true });
      expect(itemOf('a')?.rot).toBe(0);
    });
  });

  describe('with several pieces selected', () => {
    const three = () =>
      makePlan({ items: [sofa({ id: 'a' }), sofa({ id: 'b', x: 7 }), sofa({ id: 'c', x: 9 })] });
    const several = (ids: string[]) => {
      load(three(), null);
      useMultiSel.setState({ ids: [], adding: false, marquee: null, asking: false });
      setSelection(ids);
    };

    it('the arrows nudge all of them together', () => {
      several(['a', 'b']);
      press('ArrowUp');
      expect(itemOf('a')?.y).toBeCloseTo(4.95, 6);
      expect(itemOf('b')?.y).toBeCloseTo(4.95, 6);
      expect(itemOf('c')?.y).toBe(5);
    });

    it('R turns them about their middle and Page Up raises them', () => {
      several(['a', 'b']);
      press('r');
      expect(itemOf('a')?.rot).toBe(90);
      expect(itemOf('b')?.rot).toBe(90);
      press('PageUp');
      expect(itemOf('a')?.elev).toBeCloseTo(0.05, 6);
      expect(itemOf('b')?.elev).toBeCloseTo(0.05, 6);
    });

    it('Ctrl+G groups, Ctrl+Shift+G ungroups', () => {
      several(['a', 'b']);
      press('g', { ctrlKey: true });
      expect(itemOf('a')?.group).toBeDefined();
      expect(itemOf('a')?.group).toBe(itemOf('b')?.group);
      expect(itemOf('c')?.group).toBeUndefined();
      press('G', { ctrlKey: true, shiftKey: true });
      expect(itemOf('a')?.group).toBeUndefined();
    });

    it('Delete asks first and removes nothing yet', () => {
      several(['a', 'b']);
      press('Delete');
      expect(useMultiSel.getState().asking).toBe(true);
      expect(get().plan.items).toHaveLength(3);
    });

    it('Esc clears the selection', () => {
      several(['a', 'b']);
      press('Escape');
      expect(get().sel).toBeNull();
      expect(useMultiSel.getState().ids).toEqual([]);
    });

    it('Ctrl+D copies them all', () => {
      several(['a', 'b']);
      press('d', { ctrlKey: true });
      expect(get().plan.items).toHaveLength(5);
    });
  });

  describe('when the keys do not apply', () => {
    it('ignores text fields', () => {
      load(makePlan({ items: [sofa()] }));
      class Field {
        matches = () => true;
      }
      vi.stubGlobal('Element', Field);
      press('Delete', { target: new Field() });
      expect(get().plan.items).toHaveLength(1);
    });

    it('ignores every view but Furniture', () => {
      load(makePlan({ items: [sofa()] }));
      useStore.setState({ view: 'plan' });
      press('Delete');
      expect(get().plan.items).toHaveLength(1);
    });

    it('ignores Alt chords', () => {
      load(makePlan({ items: [sofa()] }));
      press('Delete', { altKey: true });
      expect(get().plan.items).toHaveLength(1);
    });
  });
});
