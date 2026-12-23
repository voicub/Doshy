// The front (or rear) elevation of a rack as plain rectangles: which piece sits in which rows and columns, where the free gaps are, and the pixel grid the SVG is drawn on.
// Columns are fractions of the rail opening AS SEEN on screen, so the rear view is the mirror image of the front (a half piece in slot 0 is on the left from the front and on the right from the rear).
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { freeGaps, type Face, type Gap } from './rack-fit.utils';
import { gearDefOf, rackDefOf } from './rack-geometry.utils';
import { MINI_RAIL_M, RAIL_OPENING_M, type GearSpec, type RackSpec } from './rack.model';

export type Cols = { x: number; w: number };
export type GearDef = Def & { gear: GearSpec };
export type ElevationDevice = {
  item: Item;
  def: GearDef;
  u: number;
  n: number;
  cols: Cols;
  slot: 0 | 1;
  half: boolean;
};
export type ElevationStrip = { item: Item; def: GearDef; side: 'left' | 'right' };
export type ElevationGap = Gap & { cols: Cols };
export type Elevation = {
  spec: RackSpec;
  devices: ElevationDevice[];
  strips: ElevationStrip[];
  gaps: ElevationGap[];
  /** Pieces on the other face (hidden in this view). */
  other: number;
};

const FULL: Cols = { x: 0, w: 1 };
const LEFT: Cols = { x: 0, w: 0.5 };
const RIGHT: Cols = { x: 0.5, w: 0.5 };
const MINI = MINI_RAIL_M / RAIL_OPENING_M;

const faceOf = (it: Item): Face => (it.mount?.face === 'rear' ? 'rear' : 'front');

/** The columns a piece takes on screen. A 10 inch piece in a 19 inch rack sits centred on its ears. */
export function colsOf(spec: RackSpec, gear: GearSpec, slot: 0 | 1, face: Face): Cols {
  if (gear.width === 'half') return (slot === 1) === (face === 'front') ? RIGHT : LEFT;
  if (gear.width === '10' && spec.width === '19') return { x: (1 - MINI) / 2, w: MINI };
  return FULL;
}

/** The columns of a free gap: mask 1 is the slot 0 half, mask 2 the slot 1 half. */
function gapCols(mask: 1 | 2 | 3, face: Face): Cols {
  if (mask === 3) return FULL;
  return (mask === 2) === (face === 'front') ? RIGHT : LEFT;
}

/** What to draw for one face of a rack: its pieces by row, the vertical strips (shown on both faces, they stand beside the rails), and the free gaps. Null when the item is not a rack. */
export function elevationOf(rack: Item, items: readonly Item[], face: Face): Elevation | null {
  const spec = rackDefOf(rack.kind)?.rack;
  if (!spec) return null;
  const devices: ElevationDevice[] = [];
  const strips: ElevationStrip[] = [];
  let other = 0;
  for (const it of items) {
    if (it.mount?.rack !== rack.id) continue;
    const def = gearDefOf(it.kind);
    if (!def) continue;
    const slot = it.mount.slot === 1 ? 1 : 0;
    if (def.gear.u === 0) {
      strips.push({ item: it, def, side: (slot === 1) === (face === 'front') ? 'right' : 'left' });
      continue;
    }
    if (faceOf(it) !== face) {
      other++;
      continue;
    }
    devices.push({
      item: it,
      def,
      u: it.mount.u,
      n: def.gear.u,
      cols: colsOf(spec, def.gear, slot, face),
      slot,
      half: def.gear.width === 'half',
    });
  }
  const gaps = freeGaps(rack, items, face).map((g) => ({ ...g, cols: gapCols(g.mask, face) }));
  return { spec, devices, strips, gaps, other };
}

/** The pixel grid of the elevation SVG: `cap` rows from `padTop`, row `cap` at the top. */
export type Grid = {
  cap: number;
  rowPx: number;
  padTop: number;
  /** Width of the whole drawing, of the ruler and of the posts either side of the rail opening. */
  width: number;
  ruler: number;
  post: number;
  height: number;
};

const PAD_TOP = 10;
const PAD_BOTTOM = 14;
export const MIN_ROW_PX = 14;
export const MIN_ROW_COARSE_PX = 22;

/** A small rack gets tall rows so a device has room for its readout; a big one is kept compact and scrolls. A finger needs 22 px at least, a mouse 14. */
export function gridOf(cap: number, coarse: boolean, width = 384): Grid {
  const ideal = cap <= 12 ? 34 : cap <= 24 ? 24 : 20;
  const rowPx = Math.max(coarse ? MIN_ROW_COARSE_PX : MIN_ROW_PX, ideal);
  return {
    cap,
    rowPx,
    padTop: PAD_TOP,
    width,
    ruler: 24,
    post: 14,
    height: PAD_TOP + cap * rowPx + PAD_BOTTOM,
  };
}

/** y of the top edge of a piece `n` rows tall whose lowest row is `u`. */
export const rowTop = (g: Grid, u: number, n = 1): number =>
  g.padTop + (g.cap - (u + n - 1)) * g.rowPx;

/** x and width of the rail opening, and x of the left post. */
export const railX = (g: Grid): number => g.ruler + g.post;
export const railW = (g: Grid): number => g.width - 2 * (g.ruler + g.post);

/** Longest text of `max` characters: cut with three dots when it is longer. */
export function fitText(text: string, max: number): string {
  if (max <= 0) return '';
  if (text.length <= max) return text;
  return max <= 3 ? text.slice(0, max) : `${text.slice(0, max - 3).trimEnd()}...`;
}

/** How many characters fit in `px` pixels at the elevation's small type (about 6.2 px a character). */
export const charsIn = (px: number): number => Math.max(0, Math.floor(px / 6.2));

/** How many of the chips (shown right to left) fit in `px` pixels, each `text` wide plus 14 px of dot and gap. */
export function chipsThatFit(texts: readonly string[], px: number): number {
  let used = 0;
  let k = 0;
  for (const t of texts) {
    used += t.length * 6.2 + 14;
    if (used > px) break;
    k++;
  }
  return k;
}
