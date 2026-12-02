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

describe('traceSnapPoint with the lines found in the picture', () => {
  // image y 300 from x 100 to 700 is the plan line y = 0 from x = -3 to 3; image x 400 from y 100 to 500 is x = 0 from y = -2 to 2
  const level = { x1: 100, y1: 300, x2: 700, y2: 300, strength: 1 };
  const upright = { x1: 400, y1: 100, x2: 400, y2: 500, strength: 1 };
  beforeEach(() => {
    setup();
    useTraceUi.getState().clearSuggestions();
    useTraceUi.getState().setEdges(TRACE_ID, [level, upright]);
  });
  const at = (
    p: { x: number; y: number },
    reach = 0.3,
    skip?: (q: { x: number; y: number }) => boolean,
  ) => {
    const got = traceSnapPoint(p, reach, skip);
    return got && { x: Math.round(got.x * 1e6) / 1e6, y: Math.round(got.y * 1e6) / 1e6 };
  };

  it('locks onto the nearest point of a line within reach', () => {
    expect(at({ x: 1, y: 0.1 })).toEqual({ x: 1, y: 0 });
  });

  it('locks onto the corner where two lines cross', () => {
    expect(at({ x: 0.1, y: 0.1 })).toEqual({ x: 0, y: 0 });
  });

  it('is null when no line is within reach', () => {
    expect(at({ x: 1, y: 1 })).toBeNull();
  });

  it('prefers the suggestion points to the lines', () => {
    useTraceUi.getState().setSuggestions(TRACE_ID, [makeSeg()]);
    expect(at({ x: 1.9, y: 0.1 })).toEqual({ x: 2, y: 0 });
    expect(at({ x: 1, y: 0.1 })).toEqual({ x: 1, y: 0 });
  });

  it('does nothing while snapping to the lines is off', () => {
    useTraceUi.getState().setEdgeSnap(false);
    expect(at({ x: 1, y: 0.1 })).toBeNull();
  });

  it('ignores lines that belong to another picture', () => {
    useTraceUi.getState().setEdges('trace-other', [level]);
    expect(at({ x: 1, y: 0.1 })).toBeNull();
  });

  it('is null while the picture is hidden or the plan has none', () => {
    useStore.setState({ plan: makePlan({ trace: makeTrace({ hidden: true }) }) });
    expect(at({ x: 1, y: 0.1 })).toBeNull();
    useStore.setState({ plan: makePlan() });
    expect(at({ x: 1, y: 0.1 })).toBeNull();
  });

  it('skips a point the caller refuses', () => {
    expect(at({ x: 0.1, y: 0.1 }, 0.3, (q) => q.x === 0 && q.y === 0)).toBeNull();
  });

  it('follows the picture when it moves and turns', () => {
    useStore.setState({ plan: makePlan({ trace: makeTrace({ x: 10 }) }) });
    expect(at({ x: 11, y: 0.1 })).toEqual({ x: 11, y: 0 });
    expect(at({ x: 1, y: 0.1 })).toBeNull();
    useStore.setState({ plan: makePlan({ trace: makeTrace({ rotation: 90 }) }) });
    expect(at({ x: 0.1, y: 1 })).toEqual({ x: 0, y: 1 });
  });
});
