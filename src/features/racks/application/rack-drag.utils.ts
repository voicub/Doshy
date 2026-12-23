// Dragging a piece of equipment to another U: pointer position to a snapped row, a nearby free place when the exact row is taken, and whether it fits. Pure (view box pixels in, a mount out).
import type { Item } from '@/features/plans/domain/plan.model';
import { checkFit, type Face, type FitResult } from '@/features/racks/domain/rack-fit.utils';
import { railW, railX, type Grid } from '@/features/racks/domain/rack-elevation.utils';
import type { GearSpec, Mount } from '@/features/racks/domain/rack.model';

/** A drag that ends within this many rows of a free place lands there (a piece dropped a hair too low still goes in the gap it was aimed at). */
export const SNAP_ROWS = 1;
/** A press that moves less than this many pixels is a tap, not a drag. */
export const DRAG_SLOP_PX = 6;

/** The row (1 based, may lie outside 1..cap) whose band contains view box height `y`. */
export const rowAtY = (g: Grid, y: number): number => g.cap - Math.floor((y - g.padTop) / g.rowPx);

/** Keeps a piece `n` rows tall inside the rack. */
export const clampU = (u: number, cap: number, n: number): number =>
  Math.min(Math.max(1, cap - n + 1), Math.max(1, u));

/** The lowest row after dragging from `startY` to `y`: whole rows, the same row for a small move. Up on screen is a higher U. */
export function dragRow(g: Grid, startU: number, startY: number, y: number, n: number): number {
  return clampU(startU - Math.round((y - startY) / g.rowPx), g.cap, n);
}

/** Which half of the rail opening a pointer at view box `x` is over, as a slot: from the front the left half is slot 0, from the rear it is slot 1. */
export function slotAtX(g: Grid, x: number, face: Face): 0 | 1 {
  const left = x < railX(g) + railW(g) / 2;
  return (left === (face === 'front') ? 0 : 1) as 0 | 1;
}

export type DragTarget = {
  mount: Mount;
  fit: FitResult;
  /** The exact row was taken and the nearest free one was used instead. */
  snapped: boolean;
  /** Differs from where the piece is now. */
  moved: boolean;
};

type DragInput = {
  rack: Item;
  items: readonly Item[];
  /** The piece being dragged (it never blocks itself). */
  item: Item;
  gear: GearSpec;
  grid: Grid;
  startY: number;
  y: number;
  x: number;
};

const sameMount = (a: Mount, b: Mount) =>
  a.u === b.u && (a.face ?? 'front') === (b.face ?? 'front') && (a.slot ?? 0) === (b.slot ?? 0);

/**
 * Where a piece lands when it is let go at (x, y): the snapped row, and the half row for a half width piece. When that place is taken the nearest free row within `SNAP_ROWS` is used
 * (`snapped`); when none is free the answer is the exact row with the reason it is refused, so the preview can say why. A 0U strip does not move by rows: only its side changes with x.
 */
export function dragTarget(i: DragInput): DragTarget | null {
  const from = i.item.mount;
  if (!from) return null;
  const face: Face = from.face === 'rear' ? 'rear' : 'front';
  const slot = i.gear.width === 'half' || i.gear.u === 0 ? slotAtX(i.grid, i.x, face) : undefined;
  const base: Omit<Mount, 'u'> = { rack: from.rack, face };
  const at = (u: number): Mount => ({ ...base, u, ...(slot === undefined ? {} : { slot }) });
  const fits = (m: Mount) => checkFit(i.rack, i.items, i.item.kind, m, i.item.id);
  const done = (mount: Mount, fit: FitResult, snapped: boolean): DragTarget => ({
    mount,
    fit,
    snapped,
    moved: !sameMount(mount, from),
  });
  if (i.gear.u === 0) {
    const m = at(0);
    return done(m, fits(m), false);
  }
  const exact = at(dragRow(i.grid, from.u, i.startY, i.y, i.gear.u));
  const first = fits(exact);
  if (first.ok) return done(exact, first, false);
  for (let d = 1; d <= SNAP_ROWS; d++)
    for (const u of [exact.u - d, exact.u + d]) {
      if (u < 1 || u + i.gear.u - 1 > i.grid.cap) continue;
      const m = at(u);
      const r = fits(m);
      if (r.ok) return done(m, r, true);
    }
  return done(exact, first, false);
}
