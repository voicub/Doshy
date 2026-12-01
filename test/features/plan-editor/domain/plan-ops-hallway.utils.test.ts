import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setHallLookIn } from '@/features/plan-editor/domain/plan-ops-hallway.utils';
import { hallLookOf } from '@/features/plans/domain/hallway-look.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

describe('setHallLookIn', () => {
  const plan = makePlan();

  it('saves only what differs from the default, so an untouched corridor stays untouched', () => {
    const a = setHallLookIn(plan, { lift: { finish: 'brass' }, length: 7 });

    expect(a.building?.hallway).toEqual({ lift: { finish: 'brass' } });
    expect(hallLookOf(a).lift.finish).toBe('brass');
  });

  it('merges a group field by field and puts a field back with undefined', () => {
    const a = setHallLookIn(plan, { lift: { finish: 'brass', speed: 'fast' } });
    const b = setHallLookIn(a, { lift: { width: 1.2 } });

    expect(b.building?.hallway?.lift).toEqual({ finish: 'brass', speed: 'fast', width: 1.2 });

    const c = setHallLookIn(b, { lift: { finish: undefined, speed: undefined, width: undefined } });
    expect(c.building?.hallway).toBeUndefined();
  });

  it('bounds numbers, drops unknown choices and keeps neighbour mats as plain booleans', () => {
    const a = setHallLookIn(plan, {
      length: 99,
      width: 0,
      floor: 'lava' as never,
      neighbours: { count: 99, mats: true },
    });

    expect(a.building?.hallway).toEqual({
      length: 12,
      width: 1.4,
      neighbours: { count: 6, mats: true },
    });
    expect(
      setHallLookIn(a, { neighbours: { mats: false } }).building?.hallway?.neighbours?.mats,
    ).toBe(false);
    expect(
      setHallLookIn(a, { neighbours: { mats: undefined } }).building?.hallway?.neighbours?.mats,
    ).toBeUndefined();
  });

  it('answers the same plan when nothing changes, and keeps the building type and entrance', () => {
    const a = setHallLookIn(
      { ...plan, building: { type: 'apartment', entry: 'hallway' } },
      { length: 5 },
    );

    expect(setHallLookIn(a, { length: 5 })).toBe(a);
    expect(setHallLookIn(plan, { length: 7 })).toBe(plan);
    expect(a.building).toMatchObject({ type: 'apartment', entry: 'hallway' });
  });

  it('never touches the rest of the plan', () => {
    const a = setHallLookIn(plan, { lightColor: '#ffd08a' });

    expect({ ...a, building: undefined, levels: undefined }).toEqual({
      ...plan,
      building: undefined,
      levels: undefined,
    });
  });
});

describe('editing the corridor in the plan store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan() });
    return () => vi.useRealTimers();
  });

  it('is one undo step per change, and redo brings it back', () => {
    const { editPlan, undo, redo } = useStore.getState();

    editPlan((p) => setHallLookIn(p, { lift: { finish: 'black' } }));
    editPlan((p) => setHallLookIn(p, { stairDoor: { state: 'closed' } }));

    expect(useStore.getState().past).toHaveLength(2);
    undo();
    expect(useStore.getState().plan.building?.hallway).toEqual({ lift: { finish: 'black' } });
    undo();
    expect(useStore.getState().plan.building?.hallway).toBeUndefined();
    redo();
    expect(useStore.getState().plan.building?.hallway).toEqual({ lift: { finish: 'black' } });
  });

  it('a change that changes nothing is no undo step', () => {
    useStore.getState().editPlan((p) => setHallLookIn(p, { length: 7 }));

    expect(useStore.getState().past).toHaveLength(0);
  });
});
