import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  endJoined,
  endsAt,
  moveDrag,
  type Drag,
} from '@/features/plan-editor/application/drag-move.utils';
import { gsnap } from '@/features/plan-editor/domain/plan-point.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const at =
  (raw: Pt) =>
  (grid = 0.05) => ({ x: gsnap(raw.x, grid), y: gsnap(raw.y, grid) });

/** The pointer at one move event: `plan` is the store's plan, `raw` the exact pointer, snapped with the grid asked for. */
function envAt(raw: Pt, over: { shiftKey?: boolean; altKey?: boolean; grid?: number } = {}) {
  const deltas: Pt[] = [];
  const roomLast = { current: { x: 0, y: 0 } };
  const roomTotal = { current: { x: 0, y: 0 } };
  const snap = at(raw);
  return {
    deltas,
    roomLast,
    roomTotal,
    env: {
      plan: get().plan,
      raw,
      shiftKey: false,
      altKey: false,
      grid: 0.05,
      ...over,
      at: snap,
      wallPoint: () => snap(),
      pillarPoint: (p: Pt) => ({ x: gsnap(p.x, 0.05), y: gsnap(p.y, 0.05) }),
      roomLast,
      roomTotal,
      setDelta: (d: Pt) => void deltas.push(d),
    },
  };
}
const show = (plan: Plan) => {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan });
};

describe('wall ends', () => {
  const corner = makePlan({
    walls: [
      makeWall({ id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } }),
      makeWall({ id: 'w2', a: { x: 4, y: 0 }, b: { x: 4, y: 3 } }),
      makeWall({ id: 'far', a: { x: 9, y: 9 }, b: { x: 10, y: 9 } }),
    ],
    openings: [makeOpening({ id: 'o1', wallId: 'w1', t: 0.5 })],
  });

  it('endsAt finds every wall end at a corner, with its wall and its openings', () => {
    const ends = endsAt(corner, { x: 4, y: 0 });
    expect(ends.map((e) => [e.id, e.end])).toEqual([
      ['w1', 'b'],
      ['w2', 'a'],
    ]);
    expect(ends[0].ops).toEqual([{ id: 'o1', t: 0.5 }]);
    expect(ends[1].ops).toEqual([]);
  });

  it('endsAt takes a hair of slack but not a centimetre', () => {
    expect(endsAt(corner, { x: 4.005, y: 0 })).toHaveLength(2);
    expect(endsAt(corner, { x: 4.02, y: 0 })).toHaveLength(0);
  });

  it('endJoined tells the corner itself from the rest', () => {
    const joined = endJoined({ kind: 'room', id: 'r', start: { x: 4, y: 0 } });
    expect(joined({ x: 4.005, y: 0 })).toBe(true);
    expect(joined({ x: 0, y: 0 })).toBe(false);
  });

  describe('dragging a corner', () => {
    beforeEach(() => show(corner));
    const drag = (): Drag => ({
      kind: 'wallEnd',
      id: 'w1',
      start: { x: 4, y: 0 },
      ends: endsAt(corner, { x: 4, y: 0 }),
    });

    it('moves every wall end of the corner together', () => {
      const { env, deltas } = envAt({ x: 6, y: 1 });
      moveDrag(drag(), env);
      expect(get().plan.walls.find((w) => w.id === 'w1')?.b).toEqual({ x: 6, y: 1 });
      expect(get().plan.walls.find((w) => w.id === 'w2')?.a).toEqual({ x: 6, y: 1 });
      expect(deltas).toEqual([{ x: 2, y: 1 }]);
    });

    it('keeps an opening its distance from the end that stays put', () => {
      const { env } = envAt({ x: 8, y: 0 });
      moveDrag(drag(), env);
      expect(get().plan.openings[0].t).toBeCloseTo(0.25); // still 2 m from the a end of an 8 m wall
    });

    it('never collapses a wall to a point', () => {
      const { env, deltas } = envAt({ x: 0.02, y: 0 });
      moveDrag(drag(), env);
      expect(get().plan.walls.find((w) => w.id === 'w1')?.b).toEqual({ x: 4, y: 0 });
      expect(deltas).toEqual([]);
    });
  });
});

describe('moving a wall', () => {
  it('shifts both ends by how far the pointer went from where it started', () => {
    show(makePlan({ walls: [makeWall({ id: 'w1' })] }));
    const { env, deltas } = envAt({ x: 2, y: 1.5 });
    moveDrag(
      { kind: 'wall', id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, start: { x: 1, y: 1 } },
      env,
    );
    expect(get().plan.walls[0]).toMatchObject({ a: { x: 1, y: 0.5 }, b: { x: 5, y: 0.5 } });
    expect(deltas).toEqual([{ x: 1, y: 0.5 }]);
  });
});

describe('moving a door or window', () => {
  const plan = makePlan({
    walls: [makeWall({ id: 'w1' })],
    openings: [makeOpening({ id: 'o1', wallId: 'w1', t: 0.5 })],
  });
  beforeEach(() => show(plan));

  it('puts the opening under the pointer along the wall', () => {
    const { env } = envAt({ x: 3, y: 0.4 });
    moveDrag({ kind: 'opening', id: 'o1', wallId: 'w1', off: 0, start: { x: 2, y: 0 } }, env);
    expect(get().plan.openings[0].t).toBeCloseTo(0.75);
  });

  it('keeps the grabbed point under the pointer with the offset', () => {
    const { env } = envAt({ x: 3, y: 0 });
    moveDrag({ kind: 'opening', id: 'o1', wallId: 'w1', off: -0.5, start: { x: 2, y: 0 } }, env);
    expect(get().plan.openings[0].t).toBeCloseTo(0.625);
  });

  it('does nothing when its wall is gone', () => {
    const { env } = envAt({ x: 3, y: 0 });
    moveDrag({ kind: 'opening', id: 'o1', wallId: 'gone', off: 0, start: { x: 2, y: 0 } }, env);
    expect(get().plan.openings[0].t).toBe(0.5);
  });
});

describe('stairs openings', () => {
  const plan = makePlan({ voids: [{ id: 'v1', x: 2, y: 2, w: 2, h: 1 }] });
  beforeEach(() => show(plan));

  it('moves by the pointer travel', () => {
    const { env, deltas } = envAt({ x: 3, y: 4 });
    moveDrag({ kind: 'void', id: 'v1', x: 2, y: 2, start: { x: 1, y: 1 } }, env);
    expect(get().plan.voids?.[0]).toMatchObject({ x: 4, y: 5, w: 2, h: 1 });
    expect(deltas).toEqual([{ x: 2, y: 3 }]);
  });

  it('resizes about the opposite corner', () => {
    const { env } = envAt({ x: 5, y: 4 });
    moveDrag(
      { kind: 'voidCorner', id: 'v1', corner: 'se', x: 2, y: 2, w: 2, h: 1, start: { x: 4, y: 3 } },
      env,
    );
    expect(get().plan.voids?.[0]).toMatchObject({ x: 2, y: 2, w: 3, h: 2 });
  });

  it('flips over the fixed corner and never gets thinner than 30 cm', () => {
    const { env } = envAt({ x: 1, y: 2.5 });
    moveDrag(
      { kind: 'voidCorner', id: 'v1', corner: 'se', x: 2, y: 2, w: 2, h: 1, start: { x: 4, y: 3 } },
      env,
    );
    expect(get().plan.voids?.[0]).toMatchObject({ x: 1, y: 2, w: 1, h: 0.5 });
    const tiny = envAt({ x: 2.1, y: 2.1 });
    moveDrag(
      { kind: 'voidCorner', id: 'v1', corner: 'se', x: 2, y: 2, w: 2, h: 1, start: { x: 4, y: 3 } },
      tiny.env,
    );
    expect(get().plan.voids?.[0]).toMatchObject({ w: 0.3, h: 0.3 });
  });
});

describe('moving a room', () => {
  const plan = makePlan({
    rooms: [
      makeRoom({ id: 'r1' }),
      makeRoom({ id: 'alcove', parent: 'r1', x: 4, y: 0, w: 1, h: 1 }),
    ],
    walls: [makeWall({ id: 'w1' })],
    items: [makeItem({ id: 'sofa', x: 1, y: 1 })],
  });
  beforeEach(() => show(plan));
  const room = (id: string) => get().plan.rooms.find((r) => r.id === id)!;

  it('moves the room with its walls and furniture, and reports the total', () => {
    const { env, deltas, roomLast, roomTotal } = envAt({ x: 1, y: 0.5 });
    moveDrag({ kind: 'room', id: 'r1', start: { x: 0, y: 0 } }, env);
    expect(room('r1')).toMatchObject({ x: 1, y: 0.5 });
    expect(get().plan.items[0]).toMatchObject({ x: 2, y: 1.5 });
    expect(roomLast.current).toEqual({ x: 1, y: 0.5 });
    expect(roomTotal.current).toEqual({ x: 1, y: 0.5 });
    expect(deltas).toEqual([{ x: 1, y: 0.5 }]);
  });

  it('does nothing while the pointer has not moved since the last event', () => {
    const { env, deltas } = envAt({ x: 0, y: 0 });
    moveDrag({ kind: 'room', id: 'r1', start: { x: 0, y: 0 } }, env);
    expect(deltas).toEqual([]);
    expect(get().past).toHaveLength(0);
  });

  it('moves the floor alone with Alt', () => {
    const { env } = envAt({ x: 1, y: 0 }, { altKey: true });
    moveDrag({ kind: 'room', id: 'r1', start: { x: 0, y: 0 } }, env);
    expect(room('r1').x).toBe(1);
    expect(get().plan.items[0].x).toBe(1);
  });

  it('drags the whole room when an alcove is grabbed', () => {
    const { env } = envAt({ x: 1, y: 0 });
    moveDrag({ kind: 'room', id: 'alcove', start: { x: 0, y: 0 } }, env);
    expect(room('r1').x).toBe(1);
    expect(room('alcove').x).toBe(5);
  });

  it('uses the quarter metre grid with Shift', () => {
    const { env } = envAt({ x: 1.1, y: 0 }, { shiftKey: true });
    moveDrag({ kind: 'room', id: 'r1', start: { x: 0, y: 0 } }, env);
    expect(room('r1').x).toBe(1);
  });

  it('ignores a room that no longer exists', () => {
    const { env, deltas } = envAt({ x: 1, y: 0 });
    moveDrag({ kind: 'room', id: 'gone', start: { x: 0, y: 0 } }, env);
    expect(deltas).toEqual([]);
  });
});

describe('moving a piece or a pillar grip', () => {
  const pillar = makeItem({ id: 'p1', kind: 'column', x: 5, y: 5, w: 0.3, d: 0.3 });
  beforeEach(() => show(makePlan({ items: [pillar] })));

  it('puts the piece where the pointer is, keeping the grabbed point under it', () => {
    const { env, deltas } = envAt({ x: 6, y: 7 });
    moveDrag(
      { kind: 'item', id: 'p1', x: 5, y: 5, off: { x: -0.5, y: 0 }, start: { x: 5.5, y: 5 } },
      env,
    );
    expect(get().plan.items[0]).toMatchObject({ x: 5.5, y: 7 });
    expect(deltas).toEqual([{ x: 0.5, y: 2 }]);
  });

  it('resizes a pillar about its centre from the grip', () => {
    const { env } = envAt({ x: 5.5, y: 5.5 });
    moveDrag({ kind: 'pillarGrip', id: 'p1', start: { x: 5.15, y: 5.15 } }, env);
    expect(get().plan.items[0]).toMatchObject({ x: 5, y: 5, w: 1, d: 1 });
  });

  it('ignores a piece that no longer exists', () => {
    const { env, deltas } = envAt({ x: 6, y: 7 });
    moveDrag(
      { kind: 'item', id: 'gone', x: 5, y: 5, off: { x: 0, y: 0 }, start: { x: 5, y: 5 } },
      env,
    );
    expect(deltas).toEqual([]);
    expect(get().plan.items[0]).toMatchObject({ x: 5, y: 5 });
  });
});
