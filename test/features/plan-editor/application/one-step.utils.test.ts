import { beforeEach, describe, expect, it, vi } from 'vitest';
import { inOneStep } from '@/features/plan-editor/application/one-step.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const A = { x: 0, y: 0 };
const get = () => useStore.getState();

describe('inOneStep', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan() });
  });

  it('makes several edits one undo step', () => {
    inOneStep(() => {
      get().addWall(A, { x: 4, y: 0 });
      get().addWall(A, { x: 0, y: 4 });
    });
    expect(get().plan.walls).toHaveLength(2);
    expect(get().past).toHaveLength(1);
    expect(get().gesture).toBe(false);
  });

  it('joins the gesture that is already open instead of opening its own', () => {
    get().beginEdit();
    inOneStep(() => get().addWall(A, { x: 4, y: 0 }));
    expect(get().gesture).toBe(true); // the caller's gesture is still open
    get().endEdit();
    expect(get().past).toHaveLength(1);
  });

  it('one undo takes the whole step back', () => {
    inOneStep(() => {
      get().addWall(A, { x: 4, y: 0 });
      get().addWall(A, { x: 0, y: 4 });
    });
    get().undo();
    expect(get().plan.walls).toHaveLength(0);
  });
});
