import { describe, expect, it, vi } from 'vitest';
import { EYE_DEFAULT, EYE_MAX, EYE_MIN } from '@/features/walkthrough/domain/walk-move.utils';

type Settings = {
  eye?: unknown;
  bob?: unknown;
  lighting?: unknown;
  map?: unknown;
  helpSeen?: unknown;
};

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const bound: (() => void)[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  return data;
}

/** The plan store reduced to what a walk touches: the view, the room mode, the working floor and the cut-away. */
function stubPlanStore() {
  vi.doMock('@/features/plans/application/plans.store', async () => {
    const { create } = await import('zustand');
    const setView = vi.fn();
    const useStore = create(() => ({
      view: 'plan',
      setView: (v: string) => {
        setView(v);
        useStore.setState({ view: v });
      },
      isolatedRoom: 'kitchen' as string | null,
      focusRoom: 'hall' as string | null,
      activeLevel: 'L1',
      cutaway: true,
      cinema: true,
      sel: { type: 'room', id: 'kitchen' } as unknown,
    }));
    return { useStore, setView };
  });
}

async function load(settings?: Settings) {
  vi.resetModules();
  const data = stubStorage(
    settings ? { 'housey-walk': JSON.stringify({ state: settings, version: 0 }) } : {},
  );
  stubPlanStore();
  const plans = await import('@/features/plans/application/plans.store');
  const walk = await import('@/features/walkthrough/application/walk.store');
  return { data, plans: plans.useStore, ...walk };
}

describe('the walk store', () => {
  it('starts not walking, with the remembered settings at their defaults', async () => {
    const { useWalk } = await load();

    expect(useWalk.getState()).toMatchObject({
      phase: 'off',
      from: null,
      aim: null,
      locked: false,
      eye: EYE_DEFAULT,
      bob: true,
      lighting: 'cozy',
      crouched: false,
      map: true,
      helpSeen: false,
    });
  });

  describe('starting a walk', () => {
    it('flies in from the live view and clears what would hide the walls a walker stands among', async () => {
      const { useWalk, plans } = await load();

      useWalk.getState().begin('hall');

      expect(useWalk.getState()).toMatchObject({
        phase: 'enter',
        from: 'hall',
        level: 'L1',
        room: '',
        aim: null,
        note: null,
        locked: false,
      });
      expect(plans.getState()).toMatchObject({
        view: 'live',
        isolatedRoom: null,
        focusRoom: null,
        cutaway: false,
        cinema: false,
        sel: null,
      });
    });

    it('keeps the live view it is already in', async () => {
      const { useWalk, plans } = await load();
      plans.setState({ view: 'live' });
      const calls = vi.fn();
      plans.subscribe((s, p) => s.view !== p.view && calls());

      useWalk.getState().begin();

      expect(calls).not.toHaveBeenCalled();
      expect(useWalk.getState().from).toBeNull();
    });

    it('does nothing while a walk is on', async () => {
      const { useWalk } = await load();
      useWalk.getState().begin('hall');

      useWalk.getState().begin('kitchen');

      expect(useWalk.getState().from).toBe('hall');
    });

    it('walkHere starts it from a room, or the front door without one', async () => {
      const { useWalk, walkHere } = await load();

      walkHere('bath');
      expect(useWalk.getState().from).toBe('bath');
      useWalk.getState().leave();
      useWalk.getState().finished();
      walkHere();

      expect(useWalk.getState()).toMatchObject({ phase: 'enter', from: null });
    });
  });

  describe('the phases', () => {
    it('arrives only from the flight in', async () => {
      const { useWalk } = await load();
      useWalk.getState().arrived();
      expect(useWalk.getState().phase).toBe('off');

      useWalk.getState().begin();
      useWalk.getState().arrived();

      expect(useWalk.getState().phase).toBe('walk');
      useWalk.getState().arrived();
      expect(useWalk.getState().phase).toBe('walk');
    });

    it('leaving puts the dashboard back as it was and flies out', async () => {
      const { useWalk, plans } = await load();
      useWalk.getState().begin('hall');
      useWalk.getState().arrived();
      useWalk.getState().setLevel('L0'); // the working floor follows the walker
      useWalk.getState().setAim({ name: 'Lamp', state: 'on', action: 'switch' });

      useWalk.getState().leave();

      expect(useWalk.getState()).toMatchObject({ phase: 'exit', aim: null });
      expect(plans.getState()).toMatchObject({
        isolatedRoom: 'kitchen',
        focusRoom: 'hall',
        activeLevel: 'L1',
        cutaway: true,
      });
    });

    it('leaving twice, or while not walking, changes nothing', async () => {
      const { useWalk, plans } = await load();
      useWalk.getState().leave();
      expect(useWalk.getState().phase).toBe('off');
      useWalk.getState().begin();
      useWalk.getState().leave();
      plans.setState({ cutaway: false });

      useWalk.getState().leave();

      expect(plans.getState().cutaway).toBe(false); // the second leave did not restore again
    });

    it('finishing the flight out ends the walk and lets go of the mouse', async () => {
      const { useWalk } = await load();
      useWalk.getState().begin();
      useWalk.getState().setLocked(true);
      useWalk.getState().leave();

      useWalk.getState().finished();

      expect(useWalk.getState()).toMatchObject({ phase: 'off', aim: null, locked: false });
    });

    it('a walk ends standing: the crouched flag goes with it', async () => {
      const { useWalk } = await load();
      useWalk.getState().begin();
      useWalk.getState().setCrouched(true);
      useWalk.getState().leave();

      useWalk.getState().finished();

      expect(useWalk.getState().crouched).toBe(false);
    });
  });

  describe('what the walker reports', () => {
    it('moving to another floor makes it the working floor', async () => {
      const { useWalk, plans } = await load();
      useWalk.getState().begin();

      useWalk.getState().setLevel('L2');

      expect(useWalk.getState().level).toBe('L2');
      expect(plans.getState().activeLevel).toBe('L2');
    });

    it('the same floor, room or aim is not published again', async () => {
      const { useWalk } = await load();
      const seen = vi.fn();
      useWalk.subscribe(seen);
      useWalk.getState().setRoom('Kitchen');
      useWalk.getState().setRoom('Kitchen');
      const aim = { name: 'Lamp', state: 'on', action: 'switch' as const };
      useWalk.getState().setAim(aim);
      useWalk.getState().setAim({ ...aim });

      expect(seen).toHaveBeenCalledTimes(2);
    });

    it('the crouched flag is published only when it changes', async () => {
      const { useWalk } = await load();
      const seen = vi.fn();
      useWalk.subscribe(seen);

      useWalk.getState().setCrouched(true);
      useWalk.getState().setCrouched(true);
      useWalk.getState().setCrouched(false);

      expect(seen).toHaveBeenCalledTimes(2);
    });

    it('a new aim, a cleared aim and a changed state are published', async () => {
      const { useWalk } = await load();
      useWalk.getState().setAim({ name: 'Lamp', state: 'on', action: 'switch' });
      useWalk.getState().setAim({ name: 'Lamp', state: 'off', action: 'switch' });
      expect(useWalk.getState().aim?.state).toBe('off');

      useWalk.getState().setAim(null);

      expect(useWalk.getState().aim).toBeNull();
    });
  });

  describe('the remembered settings', () => {
    it('keeps the eye height between 1.2 and 1.9 m', async () => {
      const { useWalk } = await load();

      useWalk.getState().setEye(5);
      expect(useWalk.getState().eye).toBe(EYE_MAX);
      useWalk.getState().setEye(0.2);

      expect(useWalk.getState().eye).toBe(EYE_MIN);
    });

    it('saves the five settings and nothing about a walk in progress', async () => {
      const { useWalk, data } = await load();
      useWalk.getState().begin('hall');
      useWalk.getState().setBob(false);
      useWalk.getState().setLighting('bright');
      useWalk.getState().setCrouched(true);
      useWalk.getState().setMap(false);
      useWalk.getState().dismissHelp();
      useWalk.getState().setEye(1.7);

      const saved = JSON.parse(data.get('housey-walk') ?? '{}') as {
        state: Record<string, unknown>;
      };

      expect(saved.state).toEqual({
        eye: 1.7,
        bob: false,
        lighting: 'bright',
        map: false,
        helpSeen: true,
      });
    });

    it('reads them back', async () => {
      const { useWalk } = await load({
        eye: 1.75,
        bob: false,
        lighting: 'natural',
        map: false,
        helpSeen: true,
      });

      expect(useWalk.getState()).toMatchObject({
        eye: 1.75,
        bob: false,
        lighting: 'natural',
        map: false,
        helpSeen: true,
        phase: 'off',
      });
    });

    it('takes each field of an outside blob on its own: junk falls back to the defaults', async () => {
      const { useWalk } = await load({
        eye: 'tall',
        bob: 'yes',
        lighting: 'disco',
        map: 3,
        helpSeen: 'true',
      });

      expect(useWalk.getState()).toMatchObject({
        eye: EYE_DEFAULT,
        bob: true,
        lighting: 'cozy',
        map: true,
        helpSeen: false,
      });
    });

    it('clamps a saved eye height', async () => {
      const { useWalk } = await load({ eye: 9 });

      expect(useWalk.getState().eye).toBe(EYE_MAX);
    });
  });
});
