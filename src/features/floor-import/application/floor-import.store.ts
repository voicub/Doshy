import { create } from 'zustand';
import type { ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import type { Xform } from '@/features/floor-import/domain/import-geom.utils';
import {
  DEFAULT_IMPORT,
  type ImportOptions,
} from '@/features/floor-import/domain/import-plan.utils';
import {
  suggestTidy,
  type TidySettings,
} from '@/features/floor-import/domain/import-prepare.utils';
import { twoPointMatch } from '@/features/floor-import/domain/import-align.utils';
import type { Pt } from '@/features/plans/domain/plan.model';

/** The placing settings the person moves: square up the walls, an extra turn, where the middle of the drawing goes. */
export type PlaceUi = { squareUp: boolean; turn: number; centre: Pt | null };

/** "Line it up": the clicks so far in the order drawing point 1, plan point 1, drawing point 2, plan point 2. */
export const MATCH_STEPS = [
  'a drawing corner',
  'the same corner on your plan',
  'a second drawing corner',
  'the same corner on your plan',
] as const;

/** Session state of the floor plan import (nothing here is saved with the plan): the file read, the settings, and the on-canvas tools. */
type FloorImportUi = {
  parsed: ParsedFloor | null;
  name: string | null;
  tidy: TidySettings | null;
  place: PlaceUi;
  options: ImportOptions;
  /** The two-point match: clicks (see MATCH_STEPS) and the transform they give once there are four. `null` = not matching. */
  matchPts: Pt[] | null;
  match: Xform | null;
  /** "Set north from the picture": the clicked points of a line, then the compass heading that line points at. */
  northPts: Pt[] | null;
  /** The wall move the person is pointing at in the list, drawn bold on the plan. */
  hoverMove: string | null;
  start: (
    parsed: ParsedFloor,
    name: string,
    centre: Pt | null,
    level: string,
    hasWalls: boolean,
  ) => void;
  clear: () => void;
  setTidy: (patch: Partial<TidySettings>) => void;
  setPlace: (patch: Partial<PlaceUi>) => void;
  setOptions: (patch: Partial<ImportOptions>) => void;
  matchStart: () => void;
  matchStop: () => void;
  matchPoint: (p: Pt) => void;
  northStart: () => void;
  northStop: () => void;
  northPoint: (p: Pt) => void;
  setHoverMove: (id: string | null) => void;
};

const QUIET = { matchPts: null, match: null, northPts: null, hoverMove: null } as const;
const NO_FILE = { parsed: null, name: null, tidy: null, ...QUIET };

export const useFloorImport = create<FloorImportUi>((set) => ({
  ...NO_FILE,
  place: { squareUp: true, turn: 0, centre: { x: 0, y: 0 } },
  options: DEFAULT_IMPORT,
  start: (parsed, name, centre, level, hasWalls) =>
    set((s) => ({
      ...NO_FILE,
      parsed,
      name,
      tidy: suggestTidy(parsed),
      place: { squareUp: parsed.source !== 'picture', turn: 0, centre },
      // nothing is lost by default: a floor with walls on it gets the drawing as a new floor
      options: {
        ...s.options,
        level,
        addMissing: false,
        mode: parsed.source === 'picture' ? 'snap' : hasWalls ? 'level' : 'replace',
      },
    })),
  clear: () => set(NO_FILE),
  // moving anything that changes where the drawing is makes an old two-point match meaningless
  setTidy: (patch) =>
    set((s) => (s.tidy ? { tidy: { ...s.tidy, ...patch }, match: null, matchPts: null } : {})),
  setPlace: (patch) =>
    set((s) => ({ place: { ...s.place, ...patch }, match: null, matchPts: null })),
  setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch } })),
  matchStart: () => set({ matchPts: [], match: null, northPts: null }),
  matchStop: () => set({ matchPts: null }),
  matchPoint: (p) =>
    set((s) => {
      if (!s.matchPts || s.matchPts.length >= 4) return {};
      const pts = [...s.matchPts, p];
      if (pts.length < 4) return { matchPts: pts };
      return { matchPts: null, match: twoPointMatch(pts[0], pts[2], pts[1], pts[3]) };
    }),
  northStart: () => set({ northPts: [], matchPts: null }),
  northStop: () => set({ northPts: null }),
  northPoint: (p) =>
    set((s) => (s.northPts && s.northPts.length < 2 ? { northPts: [...s.northPts, p] } : {})),
  setHoverMove: (hoverMove) => set({ hoverMove }),
}));
