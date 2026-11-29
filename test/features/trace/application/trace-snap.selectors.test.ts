import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trace } from '@/features/plans/domain/design-types.model';
import { useStore } from '@/features/plans/application/plans.store';
import { traceSnapPoint } from '@/features/trace/application/trace-snap.selectors';
import { useTraceUi } from '@/features/trace/application/trace-ui.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { TRACE_ID, makeSeg, makeTrace } from '@test/features/trace/domain/trace.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

// With the default picture a stroke from image (200, 300) to (600, 300) is the plan wall (-2, 0) to (2, 0).
const setup = (trace: Trace | null = makeTrace()) => {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan(trace ? { trace } : {}) });
  useTraceUi.setState(useTraceUi.getInitialState(), true);
  useTraceUi.getState().setSuggestions(TRACE_ID, [makeSeg()]);
};

describe('traceSnapPoint', () => {
  beforeEach(() => setup());

  it('locks onto the end of a suggestion within reach', () => {
    expect(traceSnapPoint({ x: 1.9, y: 0.1 }, 0.3)).toEqual({ x: 2, y: 0 });
  });

  it('is null when nothing is within reach', () => {
    expect(traceSnapPoint({ x: 0, y: 2 }, 0.3)).toBeNull();
  });

  it('skips a point the caller refuses', () => {
    expect(traceSnapPoint({ x: 1.9, y: 0 }, 0.3, (q) => q.x === 2)).toBeNull();
  });

  it('is null without suggestions', () => {
    useTraceUi.getState().clearSuggestions();
    expect(traceSnapPoint({ x: 2, y: 0 }, 1)).toBeNull();
  });

  it('is null when the suggestions belong to another picture', () => {
    useTraceUi.getState().setSuggestions('trace-other', [makeSeg()]);
    expect(traceSnapPoint({ x: 2, y: 0 }, 1)).toBeNull();
  });

  it('is null while the picture is hidden or the plan has none', () => {
    setup(makeTrace({ hidden: true }));
    expect(traceSnapPoint({ x: 2, y: 0 }, 1)).toBeNull();
    setup(null);
    expect(traceSnapPoint({ x: 2, y: 0 }, 1)).toBeNull();
  });

  it('follows the picture when it moves', () => {
    useStore.setState({ plan: makePlan({ trace: makeTrace({ x: 10 }) }) });
    expect(traceSnapPoint({ x: 12, y: 0 }, 0.3)).toEqual({ x: 12, y: 0 });
    expect(traceSnapPoint({ x: 2, y: 0 }, 0.3)).toBeNull();
  });
});
