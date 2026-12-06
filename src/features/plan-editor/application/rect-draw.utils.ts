// What releasing the pointer does to a rectangle being drawn with the Room or Stairs opening tool: drag it out, or tap two opposite corners. Pure.
import { withinTapSlop } from '@/core/utils/tap-slop.utils';
import type { Pt, Room } from '@/features/plans/domain/plan.model';

export const MIN_ROOM_DRAW = 0.5; // smallest room a drag or two taps can draw (m)
export const MIN_VOID_DRAW = 0.4; // smallest stairs opening a drag or two taps can draw (m)

/** Where the press that is going on started (client px), and whether it is the second tap of a pending corner. */
export type RectPress = { x: number; y: number; second: boolean };

/** `commit`: add the rectangle. `pend`: keep the first corner and wait for the next tap. `drop`: a drag that came out too small, forget it. */
export type RectRelease = 'commit' | 'pend' | 'drop';

/** True when both sides are at least `min` long. */
export const bigEnough = (a: Pt, b: Pt, min: number): boolean =>
  Math.abs(b.x - a.x) >= min && Math.abs(b.y - a.y) >= min;

/** True while the pointer stayed within the tap allowance of where the press began (a finger gets more room than a mouse). */
export const isRectTap = (
  press: Pick<RectPress, 'x' | 'y'>,
  at: { clientX: number; clientY: number; pointerType: string },
): boolean => withinTapSlop(at.clientX - press.x, at.clientY - press.y, at.pointerType);

/**
 * The first press that did not drag leaves its corner pending; a real drag commits where it is released, if big enough (else it is dropped).
 * The second press commits where it is released, if big enough; too small, the first corner stays so the next tap can try again.
 */
export function rectRelease(a: {
  start: Pt;
  end: Pt;
  tap: boolean;
  second: boolean;
  min: number;
}): RectRelease {
  const big = bigEnough(a.start, a.end, a.min);
  if (a.second) return big ? 'commit' : 'pend';
  if (a.tap) return 'pend';
  return big ? 'commit' : 'drop';
}

/** The rectangle between two opposite corners. */
export const cornersRect = (a: Pt, b: Pt) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(b.x - a.x),
  h: Math.abs(b.y - a.y),
});

/** Shift held, first corner inside a room: the room the new rectangle extends (L, T and U shaped rooms are rectangles joined into one). */
export const hostRoom = (rooms: readonly Room[], at: Pt): Room | undefined =>
  rooms.find(
    (r) => !r.parent && at.x >= r.x && at.x <= r.x + r.w && at.y >= r.y && at.y <= r.y + r.h,
  );
