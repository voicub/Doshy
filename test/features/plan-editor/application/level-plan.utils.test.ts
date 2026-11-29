import { beforeEach, describe, expect, it, vi } from 'vitest';
import { levelBounds, lvPlan } from '@/features/plan-editor/application/level-plan.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { makeTwoLevelPlan } from './editor-plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const show = (activeLevel: string, plan = makeTwoLevelPlan()) => {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, activeLevel });
};

describe('active level plan', () => {
  beforeEach(() => vi.useFakeTimers()); // the persisted store schedules its save with a timer

  it('holds only the walls of the active level', () => {
    show('L1');
    expect(lvPlan().walls.map((w) => w.id)).toEqual(['high']);
    show('L0');
    expect(lvPlan().walls.map((w) => w.id)).toEqual(['low']);
  });

  it('is read at call time, so it follows the level being worked on', () => {
    show('L0');
    useStore.getState().setActiveLevel('L1');
    expect(lvPlan().walls.map((w) => w.id)).toEqual(['high']);
  });

  it('bounds the active level alone', () => {
    show('L1');
    expect(levelBounds()).toMatchObject({ x0: 10, x1: 12 });
  });

  it('bounds every level while the active one is still empty', () => {
    const plan = {
      ...makeTwoLevelPlan(),
      walls: makeTwoLevelPlan().walls.filter((w) => w.level === 'L0'),
    };
    show('L1', plan);
    expect(levelBounds()).toMatchObject({ x0: 0, x1: 4 });
  });

  it('has no bounds for an empty plan', () => {
    show('L0', makePlan());
    expect(levelBounds()).toBeNull();
  });
});
