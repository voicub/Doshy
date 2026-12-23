import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOUSE_LOOK, TOUCH_LOOK } from '@/features/walkthrough/domain/walk-move.utils';
import { resetWalkInput, walkInput } from '@/features/walkthrough/domain/walk-input.utils';

const walk = vi.hoisted(() => ({
  leave: vi.fn(),
  setMap: vi.fn(),
  setAim: vi.fn(),
  setLocked: vi.fn(),
  map: true,
}));
vi.mock('@/features/walkthrough/application/walk.store', () => ({
  useWalk: {
    getState: () => ({
      leave: walk.leave,
      setMap: walk.setMap,
      setAim: walk.setAim,
      setLocked: walk.setLocked,
      map: walk.map,
    }),
  },
}));
const pick = vi.hoisted(() => ({ describe: vi.fn(), actOn: vi.fn() }));
vi.mock('@/features/walkthrough/presentation/walk-pick.utils', () => ({
  REACH_CROSSHAIR: 3.5,
  REACH_POINTER: 9,
  describe: pick.describe,
  actOn: pick.actOn,
}));

type Listener = (e: never) => void;

/** A bare event bus: `fire` calls the listeners with a plain event object (the browser's own events cannot be built trusted in a test). */
class Bus {
  readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(type: string, fn: Listener) {
    this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(fn));
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }
  count() {
    return [...this.listeners.values()].reduce((n, set) => n + set.size, 0);
  }
  fire(type: string, event: Record<string, unknown>) {
    for (const fn of this.listeners.get(type) ?? []) fn({ isTrusted: true, ...event } as never);
  }
}

class FakeElement {}

function setup(opts: { finePointer?: boolean; overlay?: boolean } = {}) {
  const win = Object.assign(new Bus(), {
    matchMedia: () => ({ matches: opts.finePointer ?? true }),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id?: number) => clearTimeout(id),
  });
  const doc = Object.assign(new Bus(), {
    pointerLockElement: null as unknown,
    overlay: opts.overlay ?? false,
    querySelector(selector: string) {
      return this.overlay && selector.includes('dialog') ? {} : null;
    },
    exitPointerLock: vi.fn(),
  });
  const wrapper = new Bus();
  const canvas = Object.assign(new Bus(), {
    parentElement: wrapper,
    requestPointerLock: vi.fn(),
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 100 }),
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', FakeElement);
  return { win, doc, wrapper, canvas };
}

async function attach(opts?: Parameters<typeof setup>[0]) {
  const world = setup(opts);
  const picker = {
    refresh: vi.fn(),
    at: vi.fn(() => null as { id: string; distance: number } | null),
  };
  const { attachWalkInput } = await import('@/features/walkthrough/presentation/walk-events.utils');
  const detach = attachWalkInput(world.canvas as unknown as HTMLCanvasElement, picker);
  return { ...world, picker, detach };
}

const key = (code: string, extra: Record<string, unknown> = {}) => ({
  code,
  target: null,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  preventDefault: vi.fn(),
  stopImmediatePropagation: vi.fn(),
  ...extra,
});
const mouse = (extra: Record<string, unknown>) => ({
  pointerType: 'mouse',
  pointerId: 1,
  button: 0,
  movementX: 0,
  movementY: 0,
  clientX: 0,
  clientY: 0,
  ...extra,
});

describe('the walkthrough input listeners', () => {
  beforeEach(() => {
    resetWalkInput();
    for (const fn of [
      walk.leave,
      walk.setMap,
      walk.setAim,
      walk.setLocked,
      pick.describe,
      pick.actOn,
    ])
      fn.mockReset();
    walk.map = true;
  });
  afterEach(() => vi.unstubAllGlobals());

  describe('looking with the mouse', () => {
    it('turns the head when the mouse moves over the picture, no click needed', async () => {
      const w = await attach();

      w.win.fire('pointermove', mouse({ target: w.canvas, movementX: 10, movementY: -5 }));

      expect(walkInput.yaw).toBeCloseTo(10 * MOUSE_LOOK);
      expect(walkInput.pitch).toBeCloseTo(-5 * MOUSE_LOOK);
    });

    it('ignores the mouse over something else (the HUD, a button)', async () => {
      const w = await attach();

      w.win.fire('pointermove', mouse({ target: {}, movementX: 10 }));

      expect(walkInput.yaw).toBe(0);
    });

    it('leaves the mouse alone while a card or dialog is open', async () => {
      const w = await attach({ overlay: true });

      w.win.fire('pointermove', mouse({ target: w.canvas, movementX: 10 }));

      expect(walkInput.yaw).toBe(0);
    });

    it('turns the head with the mouse captured, wherever the stale pointer says it is', async () => {
      const w = await attach();
      w.doc.pointerLockElement = w.canvas;

      w.win.fire('pointermove', mouse({ target: {}, movementX: 4, movementY: 2 }));

      expect(walkInput.yaw).toBeCloseTo(4 * MOUSE_LOOK);
      expect(walkInput.pitch).toBeCloseTo(2 * MOUSE_LOOK);
    });

    it('ignores events the page made up (not trusted)', async () => {
      const w = await attach();

      w.win.fire('pointermove', mouse({ isTrusted: false, target: w.canvas, movementX: 10 }));

      expect(walkInput.yaw).toBe(0);
    });
  });

  describe('looking with a finger', () => {
    it('drags to look at the touch rate and follows the finger from where it was', async () => {
      const w = await attach();

      w.win.fire('pointerdown', {
        pointerType: 'touch',
        pointerId: 7,
        target: w.canvas,
        clientX: 100,
        clientY: 100,
      });
      w.win.fire('pointermove', { pointerType: 'touch', pointerId: 7, clientX: 130, clientY: 90 });
      w.win.fire('pointermove', { pointerType: 'touch', pointerId: 7, clientX: 140, clientY: 90 });

      expect(walkInput.yaw).toBeCloseTo(40 * TOUCH_LOOK);
      expect(walkInput.pitch).toBeCloseTo(-10 * TOUCH_LOOK);
    });

    it('ignores another finger and a move with no press', async () => {
      const w = await attach();
      w.win.fire('pointermove', { pointerType: 'touch', pointerId: 7, clientX: 130, clientY: 90 });
      w.win.fire('pointerdown', {
        pointerType: 'touch',
        pointerId: 7,
        target: w.canvas,
        clientX: 100,
        clientY: 100,
      });

      w.win.fire('pointermove', { pointerType: 'touch', pointerId: 8, clientX: 300, clientY: 300 });

      expect(walkInput.yaw).toBe(0);
    });
  });

  describe('taps and clicks', () => {
    it('a tap on a device uses it at the tapped point and puts its name on screen', async () => {
      const w = await attach();
      w.picker.at.mockReturnValue({ id: 'lamp', distance: 2 });
      pick.describe.mockReturnValue({ name: 'Lamp', state: 'on', action: 'switch' });

      w.win.fire('pointerdown', {
        pointerType: 'touch',
        pointerId: 1,
        target: w.canvas,
        clientX: 250,
        clientY: 125,
      });
      w.win.fire('pointerup', {
        pointerType: 'touch',
        pointerId: 1,
        type: 'pointerup',
        clientX: 250,
        clientY: 125,
      });

      expect(w.picker.at).toHaveBeenCalledWith(0.5, -0.5, 9); // a quarter of the way in from the right and below the middle, in -1..1 both ways (up is positive), at the pointer's reach
      expect(pick.actOn).toHaveBeenCalledWith('lamp', 250, 125);
      expect(walk.setAim).toHaveBeenCalledWith({ name: 'Lamp', state: 'on', action: 'switch' });
    });

    it('a drag past the slop is a look, not a tap', async () => {
      const w = await attach();
      w.picker.at.mockReturnValue({ id: 'lamp', distance: 2 });
      pick.describe.mockReturnValue({ name: 'Lamp', state: 'on', action: 'switch' });

      w.win.fire('pointerdown', {
        pointerType: 'touch',
        pointerId: 1,
        target: w.canvas,
        clientX: 200,
        clientY: 100,
      });
      w.win.fire('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 230, clientY: 100 });
      w.win.fire('pointerup', {
        pointerType: 'touch',
        pointerId: 1,
        type: 'pointerup',
        clientX: 230,
        clientY: 100,
      });

      expect(pick.actOn).not.toHaveBeenCalled();
    });

    it('a mouse click on nothing captures the mouse', async () => {
      const w = await attach();
      w.canvas.requestPointerLock.mockClear();

      w.win.fire('pointerdown', mouse({ target: w.canvas, clientX: 200, clientY: 100 }));
      w.win.fire('pointerup', mouse({ type: 'pointerup', clientX: 200, clientY: 100 }));

      expect(w.canvas.requestPointerLock).toHaveBeenCalledTimes(1);
    });

    it('a click while the mouse is captured uses what the crosshair is on', async () => {
      const w = await attach();
      w.doc.pointerLockElement = w.canvas;
      w.picker.at.mockReturnValue({ id: 'lamp', distance: 1 });
      pick.describe.mockReturnValue({ name: 'Lamp', state: 'on', action: 'switch' });

      w.win.fire('pointerdown', mouse({ target: w.canvas }));

      expect(w.picker.at).toHaveBeenCalledWith(0, 0, 3.5);
      expect(pick.actOn).toHaveBeenCalledWith('lamp', 200, 100); // the middle of the canvas on screen
    });

    it('a device that opens a card lets the mouse go first', async () => {
      const w = await attach();
      w.doc.pointerLockElement = w.canvas;
      w.picker.at.mockReturnValue({ id: 'cam', distance: 1 });
      pick.describe.mockReturnValue({ name: 'Camera', state: 'idle', action: 'open' });

      w.win.fire('pointerdown', mouse({ target: w.canvas }));

      expect(w.doc.exitPointerLock).toHaveBeenCalledTimes(1);
    });

    it('a device that is out of reach does nothing', async () => {
      const w = await attach();
      w.doc.pointerLockElement = w.canvas;

      w.win.fire('pointerdown', mouse({ target: w.canvas }));

      expect(pick.actOn).not.toHaveBeenCalled();
      expect(walk.setAim).not.toHaveBeenCalled();
    });
  });

  describe('the keyboard', () => {
    it('holds the walking keys and keeps them from the rest of the app', async () => {
      const w = await attach();
      const down = key('KeyW');

      w.win.fire('keydown', down);

      expect([...walkInput.keys]).toEqual(['KeyW']);
      expect(down.preventDefault).toHaveBeenCalled();
      expect(down.stopImmediatePropagation).toHaveBeenCalled();
      w.win.fire('keyup', key('KeyW'));
      expect(walkInput.keys.size).toBe(0);
    });

    it('a walking key asks for the mouse to be captured', async () => {
      const w = await attach();
      w.canvas.requestPointerLock.mockClear();

      w.win.fire('keydown', key('KeyA'));

      expect(w.canvas.requestPointerLock).toHaveBeenCalledTimes(1);
    });

    it('does not capture the mouse without a fine pointer (a phone)', async () => {
      const w = await attach({ finePointer: false });

      w.win.fire('keydown', key('KeyA'));

      expect(w.canvas.requestPointerLock).not.toHaveBeenCalled();
    });

    it('does not capture the mouse while a card is open, and lets the keys through to a text field', async () => {
      const w = await attach({ overlay: true });
      const typing = new FakeElement() as FakeElement & {
        isContentEditable: boolean;
        tagName: string;
      };
      typing.isContentEditable = false;
      typing.tagName = 'INPUT';

      w.win.fire('keydown', key('KeyW', { target: typing }));
      w.win.fire('keydown', key('KeyS'));

      expect([...walkInput.keys]).toEqual(['KeyS']);
      expect(w.canvas.requestPointerLock).not.toHaveBeenCalled();
    });

    it('leaves a shortcut with Ctrl, Meta or Alt alone', async () => {
      const w = await attach();

      for (const mod of ['ctrlKey', 'metaKey', 'altKey'])
        w.win.fire('keydown', key('KeyW', { [mod]: true }));

      expect(walkInput.keys.size).toBe(0);
    });

    it('Escape leaves the walk, but with a dialog open it closes the dialog first', async () => {
      const w = await attach();
      w.win.fire('keydown', key('Escape'));
      expect(walk.leave).toHaveBeenCalledTimes(1);

      const open = await attach({ overlay: true });
      open.win.fire('keydown', key('Escape'));

      expect(walk.leave).toHaveBeenCalledTimes(1);
    });

    it('E uses what the crosshair is on, once per press', async () => {
      const w = await attach();
      w.picker.at.mockReturnValue({ id: 'lamp', distance: 1 });
      pick.describe.mockReturnValue({ name: 'Lamp', state: 'on', action: 'switch' });

      w.win.fire('keydown', key('KeyE'));
      w.win.fire('keydown', key('KeyE', { repeat: true }));

      expect(pick.actOn).toHaveBeenCalledTimes(1);
    });

    it('M shows or hides the mini-map', async () => {
      walk.map = true;
      const w = await attach();

      w.win.fire('keydown', key('KeyM'));

      expect(walk.setMap).toHaveBeenCalledWith(false);
    });

    it('Space asks for one jump per press and keeps the page from scrolling', async () => {
      const w = await attach();
      const down = key('Space');

      w.win.fire('keydown', down);
      expect(walkInput.jump).toBe(true);
      expect(down.preventDefault).toHaveBeenCalled();
      walkInput.jump = false; // the frame took it
      w.win.fire('keydown', key('Space', { repeat: true }));

      expect(walkInput.jump).toBe(false);
    });

    it('Space is left to a card or dialog that is open (it presses its focused button)', async () => {
      const w = await attach({ overlay: true });

      w.win.fire('keydown', key('Space'));

      expect(walkInput.jump).toBe(false);
    });

    it('C toggles the crouch, once per press, and keeps the browser from using the key', async () => {
      const w = await attach();
      const down = key('KeyC');

      w.win.fire('keydown', down);
      expect(walkInput.crouch).toBe(true);
      expect(down.preventDefault).toHaveBeenCalled();
      w.win.fire('keydown', key('KeyC', { repeat: true }));
      expect(walkInput.crouch).toBe(true);
      w.win.fire('keydown', key('KeyC'));

      expect(walkInput.crouch).toBe(false);
    });

    it('Ctrl held is a held key (crouch while it is down), and Ctrl with another key is left alone', async () => {
      const w = await attach();

      w.win.fire('keydown', key('ControlLeft', { ctrlKey: true }));
      expect(walkInput.keys.has('ControlLeft')).toBe(true);
      w.win.fire('keyup', key('ControlLeft'));
      expect(walkInput.keys.has('ControlLeft')).toBe(false);
      const copy = key('KeyC', { ctrlKey: true });
      w.win.fire('keydown', copy);

      expect(walkInput.crouch).toBe(false);
      expect(copy.preventDefault).not.toHaveBeenCalled();
    });
  });

  it('a window blur lets go of every held key', async () => {
    const w = await attach();
    w.win.fire('keydown', key('KeyW'));

    w.win.fire('blur', {});

    expect(walkInput.keys.size).toBe(0);
  });

  it('the scene never hears a press while walking: the wrapper stops pointer, click and context menu events in the capture phase', async () => {
    const w = await attach();
    const stop = vi.fn();

    for (const type of ['pointerdown', 'pointerup', 'click', 'contextmenu'])
      w.wrapper.fire(type, { stopPropagation: stop });

    expect(stop).toHaveBeenCalledTimes(4);
  });

  it('letting go of the mouse (Esc) is told to the store', async () => {
    const w = await attach();

    w.doc.fire('pointerlockchange', {});

    expect(walk.setLocked).toHaveBeenCalledWith(false);
  });

  describe('detaching', () => {
    it('takes every listener away, lets the mouse go and clears the input', async () => {
      const w = await attach();
      w.doc.pointerLockElement = w.canvas;
      w.win.fire('keydown', key('KeyW'));

      w.detach();

      expect(w.win.count() + w.doc.count() + w.wrapper.count()).toBe(0);
      expect(w.doc.exitPointerLock).toHaveBeenCalled();
      expect(walk.setLocked).toHaveBeenLastCalledWith(false);
      expect(walkInput.keys.size).toBe(0);
    });
  });

  it('asks the picker to collect the walls when it starts', async () => {
    const w = await attach();

    expect(w.picker.refresh).toHaveBeenCalledTimes(1);
  });
});
