// Moving the selection a small step in a screen direction: the arrow keys of the furniture view and the nudge pad (the tap alternative to dragging).
import { getCameraYaw } from '@/features/scene3d/domain/camera-yaw.utils';
import { clsOf, fp } from '@/features/plan-editor/domain/place.utils';
import { collisionWalls, settleItem } from '@/features/plan-editor/domain/placement.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Annotation } from '@/features/plans/domain/design-types.model';
import type {
  GroundArea,
  GroundPath,
  Item,
  Plan,
  Pt,
  Room,
  Sel,
  SlabVoid,
  Wall,
} from '@/features/plans/domain/plan.model';
import type { View } from '@/features/plans/domain/plan-view-state.model';
import { patchAnnotation } from '@/features/plan-editor/domain/annotations.utils';
import { movedBy } from '@/features/plan-editor/domain/annotation-tools.utils';
import { useAnnotateUi } from './annotate-ui.store';
import { inOneStep } from './one-step.utils';
import { moveItemsBy } from '@/features/plan-editor/domain/multi-ops.utils';
import { useMultiSel } from './multi-select.store';

export const NUDGE = 0.05; // one tap, one key press (m)
export const NUDGE_FINE = 0.01; // Shift + arrow
export const NUDGE_FAR = 0.25; // Ctrl or Cmd + arrow

/** A screen direction: `right` and `up` are -1, 0 or 1. */
export type NudgeDir = { right: number; up: number };

export const ARROW_DIRS: Record<string, NudgeDir> = {
  ArrowLeft: { right: -1, up: 0 },
  ArrowRight: { right: 1, up: 0 },
  ArrowUp: { right: 0, up: 1 },
  ArrowDown: { right: 0, up: -1 },
};

const PLAN_AXES: Pt[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** The plan axis a screen direction moves along when the camera's azimuth is `yawDeg` (at 0, up the screen is plan north, -y). */
export function screenAxis(dir: NudgeDir, yawDeg: number): Pt {
  const a = (yawDeg * Math.PI) / 180;
  let best = PLAN_AXES[0];
  let bestDot = -Infinity;
  for (const d of PLAN_AXES) {
    const right = d.x * Math.cos(a) - d.y * Math.sin(a);
    const up = -d.x * Math.sin(a) - d.y * Math.cos(a);
    const dot = right * dir.right + up * dir.up;
    if (dot > bestDot) [best, bestDot] = [d, dot];
  }
  return best;
}

/**
 * Move an item `step` metres along a screen direction. In the furniture view the screen is the camera's (`furniture`), collision stays on (flush-snapping would fight a 5 cm nudge);
 * in Plan mode (a pillar) the plan is not turned and nothing pushes back, like dragging it. Locked items stay put.
 */
export function nudgeItem(item: Item, dir: NudgeDir, step: number, furniture = true) {
  if (item.locked) return;
  const s = useStore.getState();
  const ax = screenAxis(dir, furniture ? getCameraYaw() : 0);
  const to = { x: item.x + ax.x * step, y: item.y + ax.y * step };
  s.patch(
    'item',
    item.id,
    furniture
      ? settleItem(fp(item), to, collisionWalls(s.plan, item.id), clsOf(item.kind, item.h), false)
      : to,
  );
}

/**
 * Move several pieces `step` metres along a screen direction: the one last clicked (else the first free one) is settled against the walls like a single nudge, and the others slide by the
 * same distance, so they keep their offsets. Locked pieces stay put.
 */
export function nudgeMany(ids: readonly string[], dir: NudgeDir, step: number) {
  const s = useStore.getState();
  const free = s.plan.items.filter((i) => ids.includes(i.id) && !i.locked);
  const lead = free.find((i) => i.id === s.sel?.id) ?? free[0];
  if (!lead) return;
  const ax = screenAxis(dir, getCameraYaw());
  const to = { x: lead.x + ax.x * step, y: lead.y + ax.y * step };
  const at = settleItem(
    fp(lead),
    to,
    collisionWalls(s.plan, lead.id),
    clsOf(lead.kind, lead.h),
    false,
  );
  s.editPlan((p) => moveItemsBy(p, ids, at.x - lead.x, at.y - lead.y));
}

/** The slice of the store the pad reads: what `nudgeTarget` takes and what a selector hands over. */
type NudgeState = { sel: Sel; plan: Plan; view: View };
type Target =
  | { kind: 'item'; item: Item }
  | { kind: 'items'; ids: readonly string[] }
  | { kind: 'room'; room: Room }
  | { kind: 'void'; void: SlabVoid }
  | { kind: 'wall'; wall: Wall }
  | { kind: 'ground'; ground: GroundArea }
  | { kind: 'path'; path: GroundPath }
  | { kind: 'note'; note: Annotation };

/**
 * What the pad moves: the selected piece (furniture view) or pillar (Plan mode), or in Plan mode the selected room, wall, stairs opening, garden area or path, or the note, arrow, dimension or zone picked
 * with the Notes tool (`note`, its id). Null for a locked piece or anything else.
 */
export function nudgeTarget(
  { sel, plan, view }: NudgeState,
  note: string | null = null,
  multi: readonly string[] = [],
): Target | null {
  if (view === 'plan' && note) {
    const a = plan.annotations?.find((x) => x.id === note);
    if (a) return { kind: 'note', note: a };
  }
  if (view === 'furniture' && multi.length > 1)
    return plan.items.some((i) => multi.includes(i.id) && !i.locked)
      ? { kind: 'items', ids: multi }
      : null;
  if (!sel || (view !== 'plan' && view !== 'furniture')) return null;
  if (sel.type === 'item') {
    const item = plan.items.find((i) => i.id === sel.id);
    return item && !item.locked ? { kind: 'item', item } : null;
  }
  if (view !== 'plan') return null;
  if (sel.type === 'room') {
    const room = plan.rooms.find((r) => r.id === sel.id);
    return room ? { kind: 'room', room } : null;
  }
  if (sel.type === 'wall') {
    const wall = plan.walls.find((w) => w.id === sel.id);
    return wall ? { kind: 'wall', wall } : null;
  }
  if (sel.type === 'void') {
    const v = plan.voids?.find((x) => x.id === sel.id);
    return v && !v.auto ? { kind: 'void', void: v } : null;
  }
  if (sel.type === 'ground') {
    const ground = plan.ground?.find((x) => x.id === sel.id);
    return ground ? { kind: 'ground', ground } : null;
  }
  if (sel.type === 'path') {
    const path = plan.paths?.find((x) => x.id === sel.id);
    return path ? { kind: 'path', path } : null;
  }
  return null;
}

/** Is there something the pad can move? A store selector (`note`: the Notes tool's picked annotation; `multi`: the pieces of a multi selection). */
export const canNudge = (
  s: NudgeState,
  note: string | null = null,
  multi: readonly string[] = [],
): boolean => nudgeTarget(s, note, multi) !== null;

/**
 * Move the current selection `step` metres along a screen direction, as one undo step (or inside the gesture already open). A room takes its walls, doors, windows, alcoves and
 * furniture with it; a wall moves alone, like dragging it. Returns false when there was nothing to move.
 */
export function nudgeSelection(dir: NudgeDir, step = NUDGE): boolean {
  const s = useStore.getState();
  const t = nudgeTarget(s, useAnnotateUi.getState().sel, useMultiSel.getState().ids);
  if (!t) return false;
  const furniture = s.view === 'furniture';
  const ax = screenAxis(dir, furniture ? getCameraYaw() : 0);
  const [dx, dy] = [ax.x * step, ax.y * step];
  const shift = (p: Pt): Pt => ({ x: p.x + dx, y: p.y + dy });
  inOneStep(() => {
    if (t.kind === 'items') nudgeMany(t.ids, dir, step);
    else if (t.kind === 'item') nudgeItem(t.item, dir, step, furniture);
    else if (t.kind === 'room') s.moveRoom(t.room.parent ?? t.room.id, dx, dy, true);
    else if (t.kind === 'wall')
      s.patch('wall', t.wall.id, { a: shift(t.wall.a), b: shift(t.wall.b) });
    else if (t.kind === 'note') {
      const { id } = t.note;
      s.editPlan((p) => patchAnnotation(p, id, movedBy(t.note, dx, dy)));
    } else if (t.kind === 'ground') s.patch('ground', t.ground.id, shift(t.ground));
    else if (t.kind === 'path') s.patch('path', t.path.id, { points: t.path.points.map(shift) });
    else s.patch('void', t.void.id, shift(t.void));
  });
  return true;
}
