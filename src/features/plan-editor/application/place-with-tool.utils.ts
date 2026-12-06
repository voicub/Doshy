import type { PointerEvent as RPE } from 'react';
import { addPillar } from '@/features/plans/domain/pillars.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { uid } from '@/core/utils/uid.utils';
import { groundDown } from '@/features/garden/application/ground-tool.store';
import { linesDown, linesPoint } from '@/features/garden/application/lines-tool.store';
import { lvPlan } from './level-plan.utils';
import { paintAt } from './paint-at.utils';
import { presetOf, usePillarUi } from './pillar-ui.store';
import { groundCtx, type PointerEnv } from './pointer-env.utils';
import { openingAt } from '@/features/plan-editor/domain/plan-point.utils';
import {
  cornersRect,
  hostRoom,
  isRectTap,
  MIN_ROOM_DRAW,
  MIN_VOID_DRAW,
  rectRelease,
} from './rect-draw.utils';
import { useWallUi } from './wall-ui.store';

/** The primary button (or a finger lifting) with the current tool: place a wall or garden line point, start (or finish) a room or stairs rectangle, place an opening or pillar, paint, start a garden shape, or select nothing. */
export function placeWithTool(e: RPE, env: PointerEnv, startPan: (e: RPE) => void) {
  const { tool, g, point, px } = env;
  const store = useStore.getState();
  if (tool === 'wall') {
    const p = point.wallPoint(e);
    g.begin();
    if (g.wallStart && (g.wallStart.x !== p.x || g.wallStart.y !== p.y))
      store.addWall(g.wallStart, p, useWallUi.getState().style);
    g.end();
    g.setCur(p);
    g.setWallStart(p); // keep chaining; Esc or Done ends
  } else if (tool === 'room' || tool === 'stairwell') {
    pressRect(e, env);
  } else if (tool === 'door' || tool === 'window') {
    const o = openingAt(
      tool,
      point.ptrOf(e),
      lvPlan().walls,
      store.openingDefaults[tool],
      env.reach,
    );
    g.begin();
    if (o) store.addOpening(o);
    g.end();
  } else if (tool === 'paint') {
    point.capture(e);
    g.begin();
    paintAt(point.rawPt(e), e, px);
  } else if (tool === 'pillar') {
    g.begin();
    store.editPlan((p) =>
      addPillar(
        p,
        env.activeLevel,
        presetOf(usePillarUi.getState().preset),
        point.pillarPoint(e),
        uid(),
      ),
    );
    g.end();
  } else if (tool === 'garden') {
    groundDown(groundCtx(env, e));
  } else if (tool === 'lines') {
    linesDown(linesPoint(point, e));
  } else {
    store.select(null);
    if (e.pointerType === 'touch' && tool === 'select') startPan(e); // touch: dragging empty canvas pans, like a map
  }
}

/** A press with the Room or Stairs opening tool: the first one sets the corner, one that finds a corner pending is the second tap and sets the opposite one. */
function pressRect(e: RPE, { tool, g, point }: PointerEnv) {
  const room = tool === 'room';
  const pending = room ? g.roomStart : g.voidStart;
  const at = point.toPlan(e);
  point.capture(e);
  g.begin();
  g.rectPress.current = { x: e.clientX, y: e.clientY, second: !!pending };
  g.setCur(at);
  if (!pending) (room ? g.setRoomStart : g.setVoidStart)(at);
}

/**
 * Releasing the pointer on a rectangle: a drag commits where it ends if big enough; a tap keeps the first corner pending (true, the undo step is closed, no edit made) and the
 * next tap commits. The caller ends the gesture when this returns false.
 */
export function releaseRectangles(e: RPE, { g, point }: PointerEnv): boolean {
  const press = g.rectPress.current;
  g.rectPress.current = null;
  const isVoid = !!g.voidStart;
  const start = g.voidStart ?? g.roomStart;
  if (!press || !start) return false;
  const end = press.second ? point.toPlan(e) : g.cur;
  const min = isVoid ? MIN_VOID_DRAW : MIN_ROOM_DRAW;
  const r = rectRelease({ start, end, tap: isRectTap(press, e), second: press.second, min });
  if (r === 'pend') {
    g.setCur(end);
    g.end();
    return true;
  }
  if (r === 'drop') return false;
  const store = useStore.getState();
  if (isVoid) store.addVoid(cornersRect(start, end));
  else {
    const host = e.shiftKey ? hostRoom(lvPlan().rooms, start) : undefined;
    store.addRoom({ ...cornersRect(start, end), ...(host ? { parent: host.id } : {}) });
  }
  return false;
}
