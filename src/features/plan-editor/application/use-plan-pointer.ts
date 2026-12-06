import { useEffect, type PointerEvent as RPE } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { siteOf } from '@/features/site/domain/site.model';
import { dragSite } from '@/features/site/domain/site-ui.utils';
import { useSiteAlign } from '@/features/site/application/site-align.store';
import { endJoined, moveDrag } from './drag-move.utils';
import { createGrabs, type Grabs } from './grabs.utils';
import { groundMove, groundUp } from '@/features/garden/application/ground-tool.store';
import { lvPlan } from './level-plan.utils';
import { paintAt } from './paint-at.utils';
import { placeWithTool, releaseRectangles } from './place-with-tool.utils';
import { planGrid } from '@/features/plan-editor/domain/plan-point.utils';
import { groundCtx, type PointerEnv } from './pointer-env.utils';
import { linesPoint } from '@/features/garden/application/lines-tool.store';
import { withinTapSlop } from '@/core/utils/tap-slop.utils';

const PAN_PICK_SLOP = 8; // px a mouse may wander on a room's floor and still count as a tap (a finger: src/core/utils/tap-slop.utils.ts)

/** The handlers of the plan canvas, and the grab helpers that handles inside it call. */
export type PlanPointer = Grabs & {
  down: (e: RPE) => void;
  move: (e: RPE) => void;
  up: (e: RPE) => void;
  /** Capture phase: middle button, or Space + primary button, pans. */
  panStart: (e: RPE) => void;
  /** Capture phase: "Drag the map" moves the map under the plan. */
  alignStart: (e: RPE) => void;
};

/** What the pointer does on the plan canvas: place with the current tool, grab and drag things, pan, and finish what a press started. */
export function usePlanPointer(env: PointerEnv): PlanPointer {
  const { tool, g, point, px } = env;
  const grabs = createGrabs(env);
  const align = useSiteAlign((s) => s.align);

  const { setRoomStart, setVoidStart } = g;
  useEffect(() => {
    // a corner waiting for its second tap belongs to the tool that set it
    setRoomStart(null);
    setVoidStart(null);
  }, [tool, setRoomStart, setVoidStart]);

  const panStart = (e: RPE) => {
    if (e.button !== 1 && !(g.space && e.button === 0)) return;
    e.preventDefault();
    e.stopPropagation();
    grabs.startPan(e);
  };

  const alignStart = (e: RPE) => {
    if (!align || e.button !== 0 || g.space || g.pan.current) return;
    e.preventDefault();
    e.stopPropagation();
    point.capture(e);
    const site = siteOf(useStore.getState().plan.site);
    g.alignDrag.current = { from: point.rawPt(e), dx: site.dx, dy: site.dy };
    g.begin();
  };

  /** Wall, door, window, pillar and line points: a mouse press places them at once; a finger places them when it lifts (a second finger arriving first cancels them), where it lifts, so it can slide to adjust. */
  const defers = (e: RPE) =>
    e.pointerType === 'touch' &&
    (tool === 'wall' ||
      tool === 'door' ||
      tool === 'window' ||
      tool === 'pillar' ||
      tool === 'lines');

  const down = (e: RPE) => {
    if (e.button !== 0) return;
    if (defers(e)) {
      g.tap.current = e.pointerId;
      move(e); // show where the point will land
      return;
    }
    placeWithTool(e, env, grabs.startPan);
  };

  const move = (e: RPE) => {
    if (g.alignDrag.current) {
      const a = g.alignDrag.current;
      const r = point.rawPt(e);
      useStore
        .getState()
        .setSite(
          dragSite({ dx: a.dx, dy: a.dy }, useStore.getState().plan.bearing ?? 0, [
            r.x - a.from.x,
            r.y - a.from.y,
          ]),
        );
      return;
    }
    const p = g.pan.current;
    if (p) {
      const k = p.v.w / (env.svg.current?.clientWidth || 1);
      const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
      if (p.pick && !withinTapSlop(dx, dy, e.pointerType, PAN_PICK_SLOP)) p.pick = undefined; // it was a drag (a finger gets more room than a mouse): look around, do not select
      env.autoFrame.current = false;
      env.setView({ ...p.v, cx: p.v.cx - dx * k, cy: p.v.cy - dy * k });
      return;
    }
    const drag = g.drag;
    const joined = drag?.kind === 'wallEnd' ? endJoined(drag) : undefined;
    g.setCur(
      tool === 'wall'
        ? point.wallPoint(e)
        : tool === 'lines'
          ? linesPoint(point, e)
          : tool === 'pillar'
            ? point.pillarPoint(e)
            : joined
              ? point.wallPoint(e, joined)
              : point.toPlan(e),
    );
    g.setPtr(point.ptrOf(e));
    if (tool === 'paint' && g.editing.current) paintAt(point.rawPt(e), e, px); // dragging with the bucket keeps painting: the whole drag is one undo step
    if (groundMove(groundCtx(env, e))) return;
    if (!drag) return;
    moveDrag(drag, {
      plan: lvPlan(),
      raw: point.rawPt(e),
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      grid: planGrid(e),
      at: (grid) => point.toPlan(e, grid),
      wallPoint: (skip) => point.wallPoint(e, skip),
      pillarPoint: (q) => point.pillarPoint(e, q),
      roomLast: g.roomLast,
      roomTotal: g.roomTotal,
      setDelta: g.setDelta,
    });
  };

  const up = (e: RPE) => {
    if (g.alignDrag.current) {
      g.finish();
      return;
    }
    if (g.pan.current) {
      const pick = g.pan.current.pick;
      g.pan.current = null;
      g.setPanning(false);
      if (pick) useStore.getState().select({ type: 'room', id: pick });
      return;
    }
    if (g.tap.current === e.pointerId) {
      g.tap.current = null;
      placeWithTool(e, env, grabs.startPan);
      g.finish();
      return;
    }
    groundUp(groundCtx(env, e));
    if (releaseRectangles(e, env)) return; // first corner kept: the next tap finishes the rectangle
    g.finish();
  };

  return { ...grabs, down, move, up, panStart, alignStart };
}
