import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARROW_DIRS,
  canNudge,
  NUDGE,
  NUDGE_FAR,
  nudgeSelection,
  screenAxis,
} from '@/features/plan-editor/application/nudge.utils';
import { useAnnotateUi } from '@/features/plan-editor/application/annotate-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan, Sel } from '@/features/plans/domain/plan.model';
import { setCameraYaw } from '@/features/scene3d/domain/camera-yaw.utils';
import { makeItem, makePlan, makeRoom, makeWall } from '@test/features/plans/domain/plan.fixture';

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
const { ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: UP, ArrowDown: DOWN } = ARROW_DIRS;
const sofa = (over = {}) => makeItem({ id: 'a', x: 5, y: 5, w: 2, d: 1, ...over });
const itemOf = (id = 'a') => get().plan.items.find((i) => i.id === id);

function load(plan: Plan, sel: Sel, view: 'furniture' | 'plan' | 'ha') {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view, sel });
}

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  setCameraYaw(0);
});

describe('screenAxis', () => {
  it('with the camera at 0, up is plan north (-y) and right is +x', () => {
    expect(screenAxis(UP, 0)).toEqual({ x: 0, y: -1 });
    expect(screenAxis(DOWN, 0)).toEqual({ x: 0, y: 1 });
    expect(screenAxis(RIGHT, 0)).toEqual({ x: 1, y: 0 });
    expect(screenAxis(LEFT, 0)).toEqual({ x: -1, y: 0 });
  });

  it('turns with the camera: a quarter turn sends Right along another axis', () => {
    expect(screenAxis(RIGHT, 90)).toEqual({ x: 0, y: -1 });
    expect(screenAxis(UP, 90)).toEqual({ x: -1, y: 0 });
    expect(screenAxis(RIGHT, 180)).toEqual({ x: -1, y: 0 });
    expect(screenAxis(UP, 180)).toEqual({ x: 0, y: 1 });
  });

  it('picks the nearest axis between quarter turns', () => {
    expect(screenAxis(UP, 20)).toEqual({ x: 0, y: -1 });
    expect(screenAxis(UP, 70)).toEqual({ x: -1, y: 0 });
  });
});

describe('the furniture view', () => {
  it('moves the selected piece 5 cm on tap, up the screen', () => {
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'furniture');
    expect(nudgeSelection(UP)).toBe(true);
    expect(itemOf()).toMatchObject({ x: 5, y: 4.95 });
    nudgeSelection(RIGHT);
    expect(itemOf()?.x).toBeCloseTo(5.05, 6);
  });

  it('follows the camera yaw', () => {
    setCameraYaw(90);
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'furniture');
    nudgeSelection(RIGHT);
    expect(itemOf()?.x).toBe(5);
    expect(itemOf()?.y).toBeCloseTo(4.95, 6);
  });

  it('takes the step it is given', () => {
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'furniture');
    nudgeSelection(DOWN, NUDGE_FAR);
    expect(itemOf()?.y).toBeCloseTo(5.25, 6);
    nudgeSelection(DOWN);
    expect(itemOf()?.y).toBeCloseTo(5.3, 6);
  });

  it('leaves a locked piece where it is, and offers no pad for it', () => {
    load(makePlan({ items: [sofa({ locked: true })] }), { type: 'item', id: 'a' }, 'furniture');
    expect(canNudge(get())).toBe(false);
    expect(nudgeSelection(UP)).toBe(false);
    expect(itemOf()?.y).toBe(5);
    expect(get().past).toHaveLength(0);
  });

  it('still stops at a wall', () => {
    const wall = makeWall({ a: { x: 3, y: 0 }, b: { x: 3, y: 10 } });
    load(
      makePlan({ items: [sofa({ x: 4.1 })], walls: [wall] }),
      { type: 'item', id: 'a' },
      'furniture',
    );
    for (let i = 0; i < 6; i++) nudgeSelection(LEFT, NUDGE_FAR);
    expect(itemOf()?.x ?? 0).toBeGreaterThan(3);
  });

  it('is one undo step per tap', () => {
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'furniture');
    nudgeSelection(UP);
    nudgeSelection(UP);
    expect(get().past).toHaveLength(2);
    get().undo();
    expect(itemOf()?.y).toBeCloseTo(4.95, 6);
  });

  it('joins a gesture that is already open (a held button is one step)', () => {
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'furniture');
    get().beginEdit();
    nudgeSelection(UP);
    nudgeSelection(UP);
    nudgeSelection(UP);
    get().endEdit();
    expect(get().past).toHaveLength(1);
    expect(itemOf()?.y).toBeCloseTo(4.85, 6);
  });

  it('does not move a room, nor anything when a room is selected', () => {
    load(makePlan({ rooms: [makeRoom()] }), { type: 'room', id: 'r1' }, 'furniture');
    expect(canNudge(get())).toBe(false);
  });
});

describe('Plan mode', () => {
  it('moves a pillar freely, with the plan as the screen', () => {
    setCameraYaw(90); // the plan is not turned by the 3D camera
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'plan');
    nudgeSelection(UP);
    nudgeSelection(RIGHT);
    expect(itemOf()?.x).toBeCloseTo(5.05, 6);
    expect(itemOf()?.y).toBeCloseTo(4.95, 6);
  });

  it('moves a room with its walls, openings and furniture, as one undo step', () => {
    const plan = makePlan({
      rooms: [makeRoom({ id: 'r1', x: 0, y: 0, w: 4, h: 3 })],
      walls: [
        makeWall({ id: 'n', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } }),
        makeWall({ id: 's', a: { x: 0, y: 3 }, b: { x: 4, y: 3 } }),
        makeWall({ id: 'w', a: { x: 0, y: 0 }, b: { x: 0, y: 3 } }),
        makeWall({ id: 'e', a: { x: 4, y: 0 }, b: { x: 4, y: 3 } }),
      ],
      items: [makeItem({ id: 'sofa', x: 2, y: 1.5 })],
    });
    load(plan, { type: 'room', id: 'r1' }, 'plan');
    expect(canNudge(get())).toBe(true);
    nudgeSelection(RIGHT, NUDGE_FAR);
    const room = get().plan.rooms[0];
    expect(room.x).toBeCloseTo(0.25, 6);
    expect(room.y).toBeCloseTo(0, 6);
    expect(get().plan.items[0].x).toBeCloseTo(2.25, 6);
    expect(get().plan.walls.every((w) => w.a.x >= 0.25 - 1e-6)).toBe(true);
    expect(get().past).toHaveLength(1);
    nudgeSelection(UP, NUDGE);
    expect(get().plan.rooms[0].y).toBeCloseTo(-0.05, 6);
    expect(get().past).toHaveLength(2);
  });

  it('an alcove moves the room it belongs to', () => {
    const plan = makePlan({
      rooms: [makeRoom({ id: 'r1' }), makeRoom({ id: 'r2', x: 4, w: 2, h: 1, parent: 'r1' })],
    });
    load(plan, { type: 'room', id: 'r2' }, 'plan');
    nudgeSelection(RIGHT);
    expect(get().plan.rooms.map((r) => r.x)).toEqual([
      expect.closeTo(0.05, 6),
      expect.closeTo(4.05, 6),
    ]);
  });

  it('moves a stairs opening, but not an automatic one', () => {
    const plan = makePlan({
      voids: [
        { id: 'v1', x: 1, y: 1, w: 1, h: 2, name: 'Stairs opening' },
        { id: 'v2', x: 5, y: 5, w: 1, h: 2, name: 'Stairs opening', auto: 'stairs' },
      ],
    });
    load(plan, { type: 'void', id: 'v1' }, 'plan');
    nudgeSelection(DOWN);
    expect(get().plan.voids?.[0]).toMatchObject({ x: 1 });
    expect(get().plan.voids?.[0].y).toBeCloseTo(1.05, 6);
    load(plan, { type: 'void', id: 'v2' }, 'plan');
    expect(canNudge(get())).toBe(false);
  });

  it('moves a wall as a whole, keeping its length', () => {
    load(makePlan({ walls: [makeWall()] }), { type: 'wall', id: 'w1' }, 'plan');
    expect(canNudge(get())).toBe(true);
    nudgeSelection(DOWN, NUDGE_FAR);
    const w = get().plan.walls[0];
    expect(w.a.y).toBeCloseTo(0.25, 6);
    expect(w.b.y).toBeCloseTo(0.25, 6);
    expect(w.b.x - w.a.x).toBeCloseTo(4, 6);
    expect(get().past).toHaveLength(1);
  });

  it('moves a garden area and a whole path', () => {
    const plan = makePlan({
      ground: [{ id: 'g', kind: 'wood', x: 1, y: 1, w: 3, h: 2 }],
      paths: [
        {
          id: 'p',
          kind: 'wood',
          points: [
            { x: 0, y: 0 },
            { x: 2, y: 1 },
          ],
          width: 1,
        },
      ],
    });
    load(plan, { type: 'ground', id: 'g' }, 'plan');
    nudgeSelection(RIGHT);
    expect(get().plan.ground?.[0]).toMatchObject({ x: expect.closeTo(1.05, 6), y: 1, w: 3 });
    load(plan, { type: 'path', id: 'p' }, 'plan');
    nudgeSelection(DOWN, NUDGE_FAR);
    expect(get().plan.paths?.[0].points).toEqual([
      { x: 0, y: expect.closeTo(0.25, 6) },
      { x: 2, y: expect.closeTo(1.25, 6) },
    ]);
  });

  it('moves the note, arrow or zone picked with the Notes tool', () => {
    const plan = makePlan({
      annotations: [
        { id: 'n', kind: 'note', x: 1, y: 1, text: 'Socket' },
        { id: 'z', kind: 'zone', x: 2, y: 2, w: 1, h: 1, text: 'Pipe' },
        { id: 'r', kind: 'arrow', a: { x: 0, y: 0 }, b: { x: 1, y: 1 } },
      ],
    });
    load(plan, null, 'plan');
    expect(canNudge(get())).toBe(false);
    expect(canNudge(get(), 'n')).toBe(true);
    useAnnotateUi.setState({ sel: 'n' });
    nudgeSelection(RIGHT);
    expect(get().plan.annotations?.[0]).toMatchObject({ x: expect.closeTo(1.05, 6), y: 1 });
    useAnnotateUi.setState({ sel: 'r' });
    nudgeSelection(UP, NUDGE_FAR);
    expect(get().plan.annotations?.[2]).toMatchObject({
      a: { x: 0, y: expect.closeTo(-0.25, 6) },
      b: { x: 1, y: expect.closeTo(0.75, 6) },
    });
    expect(get().past).toHaveLength(2);
    useAnnotateUi.setState({ sel: null });
  });

  it('a note that is gone, or a note in the furniture view, is nothing to move', () => {
    load(
      makePlan({ annotations: [{ id: 'n', kind: 'note', x: 1, y: 1, text: 'a' }] }),
      null,
      'plan',
    );
    expect(canNudge(get(), 'gone')).toBe(false);
    load(
      makePlan({ annotations: [{ id: 'n', kind: 'note', x: 1, y: 1, text: 'a' }] }),
      null,
      'furniture',
    );
    expect(canNudge(get(), 'n')).toBe(false);
  });
});

describe('nothing to move', () => {
  it('no selection, a missing id and the Link view all say no', () => {
    load(makePlan({ items: [sofa()] }), null, 'furniture');
    expect(canNudge(get())).toBe(false);
    expect(nudgeSelection(UP)).toBe(false);
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'gone' }, 'furniture');
    expect(canNudge(get())).toBe(false);
    load(makePlan({ items: [sofa()] }), { type: 'item', id: 'a' }, 'ha');
    expect(canNudge(get())).toBe(false);
  });
});
