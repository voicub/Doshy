// Bottom-sheet detents on compact portrait screens: "peek" leaves the canvas visible, "half" is a middle stop, "full" is for long forms. Pure.

export type SheetState = 'peek' | 'half' | 'full';
/** What every sheet knows unless a caller asks for more: peek and full. */
export const DEFAULT_DETENTS: readonly SheetState[] = ['peek', 'full'];
export const TAP_PX = 8; // a press that moves less than this is a tap on the handle
export const SWIPE_PX = 40; // a drag this long changes the state
const DISMISS_PX = 90; // dragging the lowest detent down this far closes the sheet

const RANK: Record<SheetState, number> = { peek: 0, half: 1, full: 2 };

/** The detents of a sheet, lowest first, each once; an empty or missing list is the default pair. */
export function orderDetents(list?: readonly SheetState[]): readonly SheetState[] {
  const sorted = [...new Set(list)].sort((a, b) => RANK[a] - RANK[b]);
  return sorted.length ? sorted : DEFAULT_DETENTS;
}

/** The detent a sheet opens at: `initial` when the sheet has it, else its lowest. */
export function startDetent(detents: readonly SheetState[], initial?: SheetState): SheetState {
  const ordered = orderDetents(detents);
  return initial && ordered.includes(initial) ? initial : ordered[0];
}

/** One detent up (+1) or down (-1) in `detents`, staying put at the ends. A state the sheet does not have counts as its lowest. */
export function stepDetent(
  state: SheetState,
  by: 1 | -1,
  detents: readonly SheetState[] = DEFAULT_DETENTS,
): SheetState {
  const ordered = orderDetents(detents);
  const at = Math.max(0, ordered.indexOf(state));
  return ordered[Math.min(ordered.length - 1, Math.max(0, at + by))];
}

/** What a tap on the handle gives: one detent up, and from the top back to the lowest. */
export function tapDetent(
  state: SheetState,
  detents: readonly SheetState[] = DEFAULT_DETENTS,
): SheetState {
  const ordered = orderDetents(detents);
  const up = stepDetent(state, 1, ordered);
  return up === state ? ordered[0] : up;
}

/** What a handle gesture does: `dy` is the finger's vertical move in px (negative = up). A tap cycles the detents, a swipe up goes one up, a swipe down one down, and a long swipe down from the lowest one closes the sheet. */
export function afterDrag(
  state: SheetState,
  dy: number,
  detents: readonly SheetState[] = DEFAULT_DETENTS,
): SheetState | 'close' {
  if (Math.abs(dy) < TAP_PX) return tapDetent(state, detents);
  if (dy <= -SWIPE_PX) return stepDetent(state, 1, detents);
  const lowest = stepDetent(state, -1, detents) === state;
  if (dy >= DISMISS_PX && lowest) return 'close';
  if (dy >= SWIPE_PX) return stepDetent(state, -1, detents);
  return state;
}

/** Does the handle make the sheet bigger or smaller next? Names the tap's action for the handle's label. */
export function tapGrows(
  state: SheetState,
  detents: readonly SheetState[] = DEFAULT_DETENTS,
): boolean {
  return RANK[tapDetent(state, detents)] > RANK[state];
}
