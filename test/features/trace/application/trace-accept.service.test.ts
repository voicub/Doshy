import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallUi } from '@/features/plan-editor/application/wall-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import { acceptSuggestions } from '@/features/trace/application/trace-accept.service';
import { useTraceUi } from '@/features/trace/application/trace-ui.store';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { TRACE_ID, makeSeg, makeTrace } from '@test/features/trace/domain/trace.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const SUGGESTED = [makeSeg(), makeSeg({ y1: 400, y2: 400 }), makeSeg({ y1: 100, y2: 100 })];
const walls = () => useStore.getState().plan.walls;

function setup(plan = makePlan({ trace: makeTrace() })) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan });
  useTraceUi.setState(useTraceUi.getInitialState(), true);
  useTraceUi.getState().setSuggestions(TRACE_ID, SUGGESTED);
  useWallUi.setState({ style: 'plaster' });
}

describe('acceptSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted plan store schedules its save with a timer
    setup();
  });
  afterEach(() => vi.useRealTimers());

  it('adds every suggestion as a wall and empties the list', () => {
    expect(acceptSuggestions()).toBe(3);
    expect(walls().map((w) => w.a.y)).toEqual([0, 1, -2]);
    expect(useTraceUi.getState().suggestions).toEqual([]);
  });

  it('adds only the chosen ids, and only those leave the list', () => {
    expect(acceptSuggestions([1])).toBe(1);
    expect(walls()).toHaveLength(1);
    expect(walls()[0].a).toEqual({ x: -2, y: 1 });
    expect(useTraceUi.getState().suggestions.map((s) => s.id)).toEqual([0, 2]);
  });

  it('is ONE undo step', () => {
    acceptSuggestions();
    expect(walls()).toHaveLength(3);
    useStore.getState().undo();
    expect(walls()).toHaveLength(0);
  });

  it('uses the Wall tool style', () => {
    useWallUi.setState({ style: 'fence_picket' });
    acceptSuggestions([0]);
    expect(walls()[0]).toMatchObject({ style: 'fence_picket', height: 1, thickness: 0.05 });
  });

  it('puts the walls on the active level', () => {
    setup(
      makePlan({
        trace: makeTrace(),
        levels: [
          { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
          { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
        ],
      }),
    );
    useStore.setState({ activeLevel: 'L1' });
    acceptSuggestions([0]);
    expect(walls()[0].level).toBe('L1');
  });

  it('does not double a wall that is already there but still takes the suggestion off the list', () => {
    setup(
      makePlan({
        trace: makeTrace(),
        walls: [makeWall({ a: { x: -2, y: 0 }, b: { x: 2, y: 0 } })],
      }),
    );
    expect(acceptSuggestions([0])).toBe(0);
    expect(walls()).toHaveLength(1);
    expect(useTraceUi.getState().suggestions.map((s) => s.id)).toEqual([1, 2]);
  });

  it('does nothing without a picture on the plan', () => {
    setup(makePlan());
    expect(acceptSuggestions()).toBe(0);
    expect(walls()).toEqual([]);
    expect(useTraceUi.getState().suggestions).toHaveLength(3);
  });
});
