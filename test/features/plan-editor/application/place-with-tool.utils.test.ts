import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGroundDraft } from '@/features/garden/application/ground-tool.store';
import { usePaint } from '@/features/plan-editor/application/paint.store';
import { usePillarUi } from '@/features/plan-editor/application/pillar-ui.store';
import { placeWithTool } from '@/features/plan-editor/application/place-with-tool.utils';
import { useWallUi } from '@/features/plan-editor/application/wall-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan, makeRoom, makeWall } from '@test/features/plans/domain/plan.fixture';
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

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  noPan.mockClear();
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan({ walls: [makeWall({ id: 'w1' })] }), view: 'plan' });
  useWallUi.setState(useWallUi.getInitialState(), true);
  usePillarUi.setState(usePillarUi.getInitialState(), true);
  usePaint.setState(usePaint.getInitialState(), true);
  useGroundDraft.setState({ rect: null, grab: null });
});

describe('wall tool', () => {
  it('the first click only starts a wall', () => {
    const { env, g } = makeEnv('wall');
    placeWithTool(pointerAt(0, 3).e, env, noPan);
    expect(get().plan.walls).toHaveLength(1);
    expect(g.wallStart).toEqual({ x: 0, y: 3 });
  });

  it('the next click adds a wall in the chosen style and chains on from its end, as one undo step', () => {
    useWallUi.getState().setStyle('brick');
    const { env, g } = makeEnv('wall');
    placeWithTool(pointerAt(0, 3).e, env, noPan);
    placeWithTool(pointerAt(4, 3).e, env, noPan);
    expect(get().plan.walls.at(-1)).toMatchObject({
      a: { x: 0, y: 3 },
      b: { x: 4, y: 3 },
      style: 'brick',
    });
    expect(g.wallStart).toEqual({ x: 4, y: 3 });
    expect(get().past).toHaveLength(1);
  });

  it('clicking the start point again adds no zero length wall', () => {
    const { env } = makeEnv('wall');
    placeWithTool(pointerAt(1, 1).e, env, noPan);
    placeWithTool(pointerAt(1, 1).e, env, noPan);
    expect(get().plan.walls).toHaveLength(1);
  });
});

describe('door and window tools', () => {
  it('place an opening on the wall under the pointer from the tool defaults', () => {
    const { env } = makeEnv('window');
    placeWithTool(pointerAt(2, 0.2).e, env, noPan);
    expect(get().plan.openings).toHaveLength(1);
    expect(get().plan.openings[0]).toMatchObject({ wallId: 'w1', type: 'window', t: 0.5 });
    expect(get().plan.openings[0].width).toBe(get().openingDefaults.window.width);
  });

  it('place nothing away from walls', () => {
    const { env } = makeEnv('door');
    placeWithTool(pointerAt(2, 3).e, env, noPan);
    expect(get().plan.openings).toHaveLength(0);
    expect(get().past).toHaveLength(0);
  });

  it('only reach as far as the environment says', () => {
    const { env } = makeEnv('door', { reach: 0.1 });
    placeWithTool(pointerAt(2, 0.3).e, env, noPan);
    expect(get().plan.openings).toHaveLength(0);
  });
});

describe('room and stairwell tools', () => {
  it('room starts a rectangle at the snapped pointer, capturing it', () => {
    const { env, g, point } = makeEnv('room');
    placeWithTool(pointerAt(1.02, 2.01).e, env, noPan);
    expect(g.roomStart).toEqual({ x: 1, y: 2 });
    expect(point.captured).toBe(1);
    expect(get().gesture).toBe(true);
  });

  it('stairwell starts a rectangle too', () => {
    const { env, g } = makeEnv('stairwell');
    placeWithTool(pointerAt(3, 3).e, env, noPan);
    expect(g.voidStart).toEqual({ x: 3, y: 3 });
    expect(g.roomStart).toBeNull();
  });
});

describe('paint tool', () => {
  it('lays the brush on the room under the pointer inside the gesture', () => {
    useStore.setState({ plan: makePlan({ rooms: [makeRoom({ id: 'r1' })] }) });
    usePaint.getState().setBrush({ color: '#ff0000' });
    const { env, g } = makeEnv('paint');
    placeWithTool(pointerAt(2, 1.5).e, env, noPan);
    expect(get().plan.rooms[0].color).toBe('#ff0000');
    expect(get().gesture).toBe(true); // the drag goes on until the pointer lifts
    g.end();
    expect(get().past).toHaveLength(1);
  });
});

describe('pillar tool', () => {
  it('drops the chosen preset on the level being worked on', () => {
    usePillarUi.getState().set('rd40');
    const { env } = makeEnv('pillar');
    placeWithTool(pointerAt(6.02, 6).e, env, noPan);
    expect(get().plan.items).toHaveLength(1);
    expect(get().plan.items[0]).toMatchObject({
      kind: 'column_round',
      x: 6,
      y: 6,
      w: 0.4,
      d: 0.4,
      level: 'L0',
    });
    expect(get().past).toHaveLength(1);
  });
});

describe('garden tool', () => {
  it('starts a rectangle in the garden draft', () => {
    const { env, point } = makeEnv('garden');
    placeWithTool(pointerAt(10, 10).e, env, noPan);
    expect(useGroundDraft.getState().rect).toEqual({ x: 10, y: 10 });
    expect(point.captured).toBe(1);
  });
});

describe('select tool and the rest', () => {
  beforeEach(() => get().select({ type: 'wall', id: 'w1' }));

  it('a click on the empty canvas deselects', () => {
    const { env } = makeEnv('select');
    placeWithTool(pointerAt(30, 30).e, env, noPan);
    expect(get().sel).toBeNull();
    expect(noPan).not.toHaveBeenCalled();
  });

  it('a finger on the empty canvas pans like a map', () => {
    const { env } = makeEnv('select');
    const { e } = pointerAt(30, 30, { pointerType: 'touch' });
    placeWithTool(e, env, noPan);
    expect(noPan).toHaveBeenCalledWith(e);
  });

  it('a finger does not pan with a drawing tool selected', () => {
    const { env } = makeEnv('ruler');
    placeWithTool(pointerAt(30, 30, { pointerType: 'touch' }).e, env, noPan);
    expect(noPan).not.toHaveBeenCalled();
  });
});
