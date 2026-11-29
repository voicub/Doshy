import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ROOM_DRAG,
  createGrabs,
  openingDrag,
} from '@/features/plan-editor/application/grabs.utils';
import { useGroundDraft } from '@/features/garden/application/ground-tool.store';
import { useStore } from '@/features/plans/application/plans.store';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';
import { makeEnv, pointerAt } from './pointer-env.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const wall = makeWall({ id: 'w1' }); // 4 m along x

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({
    plan: makePlan({
      walls: [wall],
      openings: [makeOpening({ id: 'o1', t: 0.5 })],
      items: [makeItem({ id: 'i1' })],
    }),
    view: 'plan',
  });
  useGroundDraft.setState({ rect: null, grab: null });
});

describe('openingDrag', () => {
  it('keeps the grabbed point under the pointer', () => {
    // opening centred at 2 m, grabbed at 3 m: the centre is 1 m behind the pointer
    const drag = openingDrag(get().plan.openings[0], wall, { x: 3, y: 0 });
    expect(drag).toEqual({ kind: 'opening', wallId: 'w1', off: -1 });
  });

  it('has no offset when the wall is unknown', () => {
    expect(openingDrag(get().plan.openings[0], undefined, { x: 3, y: 0 })).toMatchObject({
      off: 0,
    });
  });
});

describe('with the select tool', () => {
  it('startDrag selects the thing, opens one undo step and starts the drag at the pointer', () => {
    const { env, g, point } = makeEnv('select');
    const { e, stopped } = pointerAt(1, 2);
    createGrabs(env).startDrag(e, 'wall', 'w1', ROOM_DRAG);
    expect(get().sel).toEqual({ type: 'wall', id: 'w1' });
    expect(get().gesture).toBe(true);
    expect(g.drag).toEqual({ kind: 'room', id: 'w1', start: { x: 1, y: 2 } });
    expect(g.delta).toEqual({ x: 0, y: 0 });
    expect(g.roomLast.current).toEqual({ x: 1, y: 2 });
    expect(stopped()).toBe(true);
    expect(point.captured).toBe(1);
  });

  it('startDrag asks for the exact pointer when the kind needs it', () => {
    const { env, g } = makeEnv('select');
    createGrabs(env).startDrag(pointerAt(3.03, 0).e, 'opening', 'o1', (raw) =>
      openingDrag(get().plan.openings[0], wall, raw),
    );
    expect(g.drag).toMatchObject({ kind: 'opening', wallId: 'w1', id: 'o1' });
    expect((g.drag as { off: number }).off).toBeCloseTo(-1.03);
  });

  it('startEnd drags every wall end at that corner and selects the wall', () => {
    const other = makeWall({ id: 'w2', a: { x: 4, y: 0 }, b: { x: 4, y: 3 } });
    useStore.setState({ plan: makePlan({ walls: [wall, other] }) });
    const { env, g } = makeEnv('select');
    createGrabs(env).startEnd(pointerAt(4, 0).e, wall, 'b');
    expect(get().sel).toEqual({ type: 'wall', id: 'w1' });
    expect(g.drag).toMatchObject({ kind: 'wallEnd', id: 'w1', start: { x: 4, y: 0 } });
    expect(g.drag && g.drag.kind === 'wallEnd' ? g.drag.ends.map((n) => n.id) : []).toEqual([
      'w1',
      'w2',
    ]);
  });

  it('startVoidCorner keeps the stairs opening as it was at drag start', () => {
    const { env, g } = makeEnv('select');
    createGrabs(env).startVoidCorner(pointerAt(2, 2).e, { id: 'v1', x: 2, y: 2, w: 2, h: 1 }, 'se');
    expect(g.drag).toEqual({
      kind: 'voidCorner',
      corner: 'se',
      x: 2,
      y: 2,
      w: 2,
      h: 1,
      id: 'v1',
      start: { x: 2, y: 2 },
    });
    expect(get().gesture).toBe(true);
  });

  it('startPillarGrip starts a grip drag', () => {
    const { env, g } = makeEnv('select');
    createGrabs(env).startPillarGrip(pointerAt(1, 1).e, get().plan.items[0]);
    expect(g.drag).toEqual({ kind: 'pillarGrip', id: 'i1', start: { x: 1, y: 1 } });
  });

  it('panRoom starts looking around and remembers the room to select on a tap', () => {
    const { env, g } = makeEnv('select');
    createGrabs(env).panRoom(pointerAt(5, 6).e, 'r1');
    expect(g.panning).toBe(true);
    expect(g.pan.current).toMatchObject({ x: 5, y: 6, pick: 'r1' });
  });

  it('grabGround hands a garden grab to the garden tool', () => {
    const area = { id: 'g1', x: 10, y: 10, w: 4, h: 4, kind: 'grass' as const };
    const { env } = makeEnv('select');
    createGrabs(env).grabGround(pointerAt(11, 11).e, {
      mode: 'move',
      type: 'ground',
      id: 'g1',
      orig: area,
    });
    expect(useGroundDraft.getState().grab).toMatchObject({ id: 'g1', start: { x: 11, y: 11 } });
    expect(get().sel).toEqual({ type: 'ground', id: 'g1' });
  });
});

describe('with any other tool, or another mouse button', () => {
  it.each([
    ['another tool', 'wall' as const, 0],
    ['the right button', 'select' as const, 2],
  ])('leaves %s alone', (_name, tool, button) => {
    const { env, g, point } = makeEnv(tool);
    const { e, stopped } = pointerAt(1, 2, { button });
    const grabs = createGrabs(env);
    grabs.startDrag(e, 'wall', 'w1', ROOM_DRAG);
    grabs.startEnd(e, wall, 'a');
    grabs.panRoom(e, 'r1');
    grabs.grabGround(e, {
      mode: 'move',
      type: 'path',
      id: 'p',
      orig: { id: 'p', kind: 'asphalt', points: [], width: 2 },
    });
    expect(g.drag).toBeNull();
    expect(g.panning).toBe(false);
    expect(get().sel).toBeNull();
    expect(get().gesture).toBe(false);
    expect(point.captured).toBe(0);
    expect(stopped()).toBe(false);
  });

  it('startPan works with any tool (a finger on the empty canvas)', () => {
    const { env, g } = makeEnv('wall');
    createGrabs(env).startPan(pointerAt(1, 1).e);
    expect(g.panning).toBe(true);
    expect(g.pan.current?.pick).toBeUndefined();
  });
});
