import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  placeWithTool,
  releaseRectangles,
} from '@/features/plan-editor/application/place-with-tool.utils';
import type { PointerEnv } from '@/features/plan-editor/application/pointer-env.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Tool } from '@/features/plans/domain/plan-view-state.model';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { makeEnv, pointerAt } from './pointer-env.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/core/services/db/db-storage.utils', () => ({
  dbStorage: () => ({
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    bind: () => undefined,
  }),
}));

const get = () => useStore.getState();
const noPan = vi.fn();
type Init = Parameters<typeof pointerAt>[2];

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan(), view: 'plan' });
});

/** One press and release, as the canvas does it (the real `up` ends the gesture when nothing is pending). */
function tapAt(env: PointerEnv, x: number, y: number, init: Init = {}) {
  placeWithTool(pointerAt(x, y, init).e, env, noPan);
  const pending = releaseRectangles(pointerAt(x, y, init).e, env);
  if (!pending) {
    env.g.finish();
    env.g.setRoomStart(null);
    env.g.setVoidStart(null);
  }
  return pending;
}

describe.each([
  ['room', 'roomStart', 'rooms'],
  ['stairwell', 'voidStart', 'voids'],
] as const)('two taps with the %s tool', (tool: Tool, start, list) => {
  const count = () => get().plan[list]?.length ?? 0;

  it('the first tap keeps the corner pending, closes the undo step and adds nothing', () => {
    const { env, g } = makeEnv(tool);
    expect(tapAt(env, 2, 2)).toBe(true);
    expect(g[start]).toEqual({ x: 2, y: 2 });
    expect(g.editing.current).toBe(false);
    expect(get().gesture).toBe(false);
    expect(get().past).toHaveLength(0);
    expect(count()).toBe(0);
  });

  it('the next tap commits the rectangle with that point as the opposite corner, as one undo step', () => {
    const { env, g } = makeEnv(tool);
    tapAt(env, 2, 2);
    expect(tapAt(env, 5, 4)).toBe(false);
    expect(count()).toBe(1);
    expect(g[start]).toBeNull();
    expect(get().past).toHaveLength(1);
    expect(get().gesture).toBe(false);
    get().undo();
    expect(count()).toBe(0);
  });

  it('the opposite corner can be up and to the left of the first', () => {
    const { env } = makeEnv(tool);
    tapAt(env, 5, 4);
    tapAt(env, 2, 2);
    expect(get().plan[list]?.[0]).toMatchObject({ x: 2, y: 2, w: 3, h: 2 });
  });

  it('a second tap too close to the first keeps the corner for another try', () => {
    const { env, g } = makeEnv(tool);
    tapAt(env, 2, 2);
    expect(tapAt(env, 2.1, 2.1)).toBe(true);
    expect(g[start]).toEqual({ x: 2, y: 2 });
    expect(count()).toBe(0);
    tapAt(env, 6, 6);
    expect(count()).toBe(1);
  });

  it('works with a finger too', () => {
    const { env } = makeEnv(tool);
    tapAt(env, 2, 2, { pointerType: 'touch' });
    tapAt(env, 6, 5, { pointerType: 'touch' });
    expect(count()).toBe(1);
  });

  it('a real drag still commits on release, as one undo step', () => {
    const { env, g } = makeEnv(tool);
    placeWithTool(pointerAt(0, 0).e, env, noPan);
    g.setCur({ x: 30, y: 20 }); // the pointer moved well past the tap allowance
    expect(releaseRectangles(pointerAt(30, 20).e, env)).toBe(false);
    g.finish();
    expect(get().plan[list]?.[0]).toMatchObject({ x: 0, y: 0, w: 30, h: 20 });
    expect(get().past).toHaveLength(1);
  });

  it('a tiny drag is dropped without an undo step', () => {
    const { env, g } = makeEnv(tool);
    placeWithTool(pointerAt(0, 0).e, env, noPan);
    g.setCur({ x: 0.1, y: 0.1 });
    // the harness reads client px as metres, so a 30 px press-to-release drag with a tiny result is faked by moving the press origin
    g.rectPress.current = { x: -30, y: -30, second: false };
    expect(releaseRectangles(pointerAt(0.1, 0.1).e, env)).toBe(false);
    g.finish();
    expect(count()).toBe(0);
    expect(get().past).toHaveLength(0);
  });

  it('a press that lost its corner (the gesture was cancelled) adds nothing', () => {
    const { env } = makeEnv(tool);
    expect(releaseRectangles(pointerAt(5, 5).e, env)).toBe(false);
    expect(count()).toBe(0);
  });
});

describe('Shift on the closing tap of a room', () => {
  it('extends the room the first corner is inside', () => {
    useStore.setState({ plan: makePlan({ rooms: [makeRoom({ id: 'r1' })] }) });
    const { env } = makeEnv('room');
    tapAt(env, 1, 1);
    tapAt(env, 7, 2, { shiftKey: true });
    const rooms = get().plan.rooms;
    expect(rooms).toHaveLength(2);
    expect(rooms.find((r) => r.id !== 'r1')?.parent).toBe('r1');
  });

  it('without Shift it is a room of its own', () => {
    useStore.setState({ plan: makePlan({ rooms: [makeRoom({ id: 'r1' })] }) });
    const { env } = makeEnv('room');
    tapAt(env, 1, 1);
    tapAt(env, 7, 2);
    expect(get().plan.rooms.find((r) => r.id !== 'r1')?.parent).toBeUndefined();
  });
});
