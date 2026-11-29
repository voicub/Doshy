import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePaint } from '@/features/plan-editor/application/paint.store';
import { paintAt, paintReach } from '@/features/plan-editor/application/paint-at.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { wallFaces } from '@/features/polyhaven/domain/materials.utils';
import { makePaintPlan } from './editor-plan.fixture';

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

const PLAIN = { altKey: false, shiftKey: false };
const RED = '#ff0000';
const get = () => useStore.getState();
const wall = () => get().plan.walls[0];

describe('paintReach', () => {
  it('is 8 screen pixels in metres', () => {
    expect(paintReach(0.1)).toBeCloseTo(0.8);
  });

  it('is never under 12 cm', () => {
    expect(paintReach(0.001)).toBe(0.12);
  });
});

describe('paintAt', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePaintPlan() });
    usePaint.setState(usePaint.getInitialState(), true);
    usePaint.getState().setBrush({ color: RED });
  });

  it('paints the floor of the room under the pointer and remembers the colour', () => {
    paintAt({ x: 2, y: 1.5 }, PLAIN, 0.01);
    expect(get().plan.rooms[0].color).toBe(RED);
    expect(usePaint.getState().recent).toEqual([RED]);
  });

  it('paints the face of a wall the pointer is on, and only that face', () => {
    paintAt({ x: 2, y: 5.1 }, PLAIN, 0.01);
    const [a, b] = wallFaces(wall());
    expect([a.color, b.color].filter((c) => c === RED)).toHaveLength(1);
  });

  it('paints the other face when the pointer is on the other side', () => {
    paintAt({ x: 2, y: 5.1 }, PLAIN, 0.01);
    const first = wallFaces(wall()).map((f) => f.color);
    useStore.setState({ plan: makePaintPlan() });
    paintAt({ x: 2, y: 4.9 }, PLAIN, 0.01);
    expect(wallFaces(wall()).map((f) => f.color)).not.toEqual(first);
  });

  it('paints both faces with Shift', () => {
    paintAt({ x: 2, y: 5.1 }, { altKey: false, shiftKey: true }, 0.01);
    expect(wallFaces(wall()).map((f) => f.color)).toEqual([RED, RED]);
  });

  it('reaches a wall by the pixel reach only: a click far from it paints nothing', () => {
    paintAt({ x: 2, y: 5.5 }, PLAIN, 0.01);
    expect(wall().color).toBeUndefined();
    expect(get().past).toHaveLength(0);
  });

  it('paints the garden area under the pointer when there is no room or wall', () => {
    usePaint.getState().setBrush({ material: { kind: 'floor', id: 'gravel' } });
    paintAt({ x: 12, y: 12 }, PLAIN, 0.01);
    expect(get().plan.ground?.[0]).toMatchObject({ id: 'g1', kind: 'gravel' });
  });

  it('does nothing over open ground', () => {
    paintAt({ x: 30, y: 30 }, PLAIN, 0.01);
    expect(get().past).toHaveLength(0);
    expect(usePaint.getState().recent).toEqual([]);
  });

  it('picks the brush up from a room with Alt, without changing the plan', () => {
    paintAt({ x: 2, y: 1.5 }, { altKey: true, shiftKey: false }, 0.01);
    expect(usePaint.getState().brush).toMatchObject({
      material: { kind: 'floor', id: 'wood' },
      color: '#c8a27a',
    });
    expect(usePaint.getState().recent).toEqual(['#c8a27a']);
    expect(get().past).toHaveLength(0);
  });

  it('picks the brush up from a garden area with Alt', () => {
    paintAt({ x: 12, y: 12 }, { altKey: true, shiftKey: false }, 0.01);
    expect(usePaint.getState().brush.material).toEqual({ kind: 'floor', id: 'grass' });
    expect(get().past).toHaveLength(0);
  });

  it('is one undo step for a whole drag opened by the caller', () => {
    get().beginEdit();
    paintAt({ x: 2, y: 1.5 }, PLAIN, 0.01);
    paintAt({ x: 2, y: 5.1 }, { altKey: false, shiftKey: true }, 0.01);
    get().endEdit();
    expect(get().past).toHaveLength(1);
    get().undo();
    expect(get().plan.rooms[0].color).toBe('#c8a27a');
    expect(wall().color).toBeUndefined();
  });
});
