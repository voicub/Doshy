import type { PointerEvent as RPE } from 'react';
import { vi } from 'vitest';
import type { Gesture } from '@/features/plan-editor/application/use-gesture';
import type { PointerEnv } from '@/features/plan-editor/application/pointer-env.utils';
import type { PlanPoint } from '@/features/plan-editor/application/use-plan-point';
import { gsnap, planGrid, type Ptr } from '@/features/plan-editor/domain/plan-point.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Tool } from '@/features/plans/domain/plan-view-state.model';
import type { Pt } from '@/features/plans/domain/plan.model';

type Init = Partial<{
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  pointerType: string;
}>;

/** A pointer event at plan point (x, y): the fake `PlanPoint` reads the plan point straight from the client coordinates. */
export function pointerAt(x: number, y: number, init: Init = {}) {
  const stop = vi.fn();
  const e = {
    clientX: x,
    clientY: y,
    pointerId: 1,
    button: 0,
    shiftKey: false,
    altKey: false,
    pointerType: 'mouse',
    stopPropagation: stop,
    ...init,
  } as unknown as RPE;
  return { e, stopped: () => stop.mock.calls.length > 0 };
}

/** A gesture that keeps its state in plain fields (the real one keeps it in React state) and opens undo steps the way the real one does. */
export function makeGesture(): Gesture {
  const g: Gesture = {
    cur: { x: 0, y: 0 },
    setCur: (v) => void (g.cur = v as Pt),
    ptr: null,
    setPtr: (v) => void (g.ptr = v as Ptr | null),
    wallStart: null,
    setWallStart: (v) => void (g.wallStart = v as Pt | null),
    roomStart: null,
    setRoomStart: (v) => void (g.roomStart = v as Pt | null),
    voidStart: null,
    setVoidStart: (v) => void (g.voidStart = v as Pt | null),
    drag: null,
    setDrag: (v) => void (g.drag = v as Gesture['drag']),
    delta: null,
    setDelta: (v) => void (g.delta = v as Pt | null),
    hover: false,
    setHover: (v) => void (g.hover = v as boolean),
    space: false,
    setSpace: (v) => void (g.space = v as boolean),
    panning: false,
    setPanning: (v) => void (g.panning = v as boolean),
    pan: { current: null },
    editing: { current: false },
    roomLast: { current: { x: 0, y: 0 } },
    roomTotal: { current: { x: 0, y: 0 } },
    alignDrag: { current: null },
    tap: { current: null },
    rectPress: { current: null },
    wallStartRef: { current: null },
    begin: () => {
      if (g.editing.current) return;
      g.editing.current = true;
      useStore.getState().beginEdit();
    },
    end: () => {
      if (!g.editing.current) return;
      g.editing.current = false;
      useStore.getState().endEdit();
    },
    finish: () => g.end(),
  };
  return g;
}

/** Pointer to plan point with an identity view: no wall end or trace snapping, only the grid. */
export function makePoint(): PlanPoint & { captured: number } {
  const state = { captured: 0 };
  const point: PlanPoint = {
    capture: () => void state.captured++,
    rawPt: (e) => ({ x: e.clientX, y: e.clientY }),
    toPlan: (e, grid = planGrid(e)) => ({ x: gsnap(e.clientX, grid), y: gsnap(e.clientY, grid) }),
    ptrOf: (e) => ({ x: e.clientX, y: e.clientY, shiftKey: e.shiftKey, altKey: e.altKey }),
    wallPoint: (e) => point.toPlan(e),
    pillarPoint: (e, p = point.rawPt(e)) => ({
      x: gsnap(p.x, planGrid(e)),
      y: gsnap(p.y, planGrid(e)),
    }),
  };
  return Object.defineProperty(point, 'captured', { get: () => state.captured }) as PlanPoint & {
    captured: number;
  };
}

/** The editor environment of one render: 1 cm per pixel, the tool given. */
export function makeEnv(tool: Tool, over: Partial<PointerEnv> = {}) {
  const g = makeGesture();
  const point = makePoint();
  const env: PointerEnv = {
    svg: { current: null },
    tool,
    activeLevel: 'L0',
    px: 0.01,
    reach: 0.5,
    g,
    point,
    viewRef: { current: { cx: 0, cy: 0, w: 10 } },
    autoFrame: { current: true },
    setView: () => undefined,
    ...over,
  };
  return { env, g, point };
}
