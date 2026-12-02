// From a file just read to measured geometry ready to preview: the layers kept, the unit and the real size, tidy walls (an expensive step, kept apart), then where it sits and
// how it is turned (a cheap step that runs on every slider move). Pure.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { LengthUnit, Measured, ParsedFloor } from './floor-import.model';
import { placeAt, squareUpTurn, toMetres } from './import-align.utils';
import { transformMeasured, wallsBox, type Xform } from './import-geom.utils';
import { bridgeOpenings } from './import-plan.utils';
import { cleanWalls, doubleLineShare } from './measured-clean.utils';
import { guessUnit, longestSide } from './import-units.utils';

/** The settings that need the walls tidied again when they change. */
export type TidySettings = {
  unit: LengthUnit;
  /** The real length (m) of the drawing's longest side when the person gave one, else null (the unit decides). */
  realLongest: number | null;
  /** Layers switched off; everything else is read. */
  layersOff: readonly string[];
  /** Walls drawn as two lines become single walls. */
  doubleLines: boolean;
};

/** The settings that only move the tidy drawing. */
export type PlaceSettings = {
  squareUp: boolean;
  /** An extra turn in degrees, clockwise. */
  turn: number;
  /** Where the middle of the walls goes; null keeps it where it is (lines that are already in plan metres). */
  centre: Pt | null;
  /** The two-point match applied last, or null. */
  match: Xform | null;
};

const DOUBLE_MAX = 0.4; // thicker than this is not one wall drawn twice

export type Tidy = { measured: Measured; notes: string[] };

/** Layers off, the unit applied, doors bridged and walls tidied. Metres. */
export function tidyMeasured(parsed: ParsedFloor, s: TidySettings): Tidy {
  const off = new Set(s.layersOff);
  const kept = (l: { layer?: string }) => !l.layer || !off.has(l.layer);
  const m = parsed.measured;
  const filtered: Measured = {
    ...m,
    walls: m.walls.filter(kept),
    openings: m.openings.filter(kept),
  };
  const inMetres = bridgeOpenings(toMetres(filtered, s.unit, s.realLongest ?? undefined));
  const cleaned = cleanWalls(inMetres.walls, { doubleMax: s.doubleLines ? DOUBLE_MAX : null });
  return { measured: { ...inMetres, walls: cleaned.walls }, notes: cleaned.notes };
}

/** The tidy drawing turned and placed: this is what the preview draws and what the plan receives. */
export function placeMeasured(t: Measured, p: PlaceSettings): Measured {
  const turn = (p.squareUp ? squareUpTurn(t) : 0) + p.turn;
  const box = wallsBox(t.walls);
  const mid = box ? { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 } : { x: 0, y: 0 };
  const placed = placeAt(t, p.centre ?? mid, turn);
  return p.match ? transformMeasured(placed, p.match) : placed;
}

// Layers whose name says they hold something other than walls start switched off (the person can switch them on).
const NOT_WALLS =
  /dim|text|hatch|grid|furn|mobil|defpoints|title|border|annot|symbol|equip|elec|plumb|light/i;

/** Starting settings for a file just read: the unit it states or the one that fits, non-wall layers off (never all of them), double lines on when the drawing is mostly that. */
export function suggestTidy(parsed: ParsedFloor): TidySettings {
  if (parsed.source === 'picture')
    return { unit: 'm', realLongest: null, layersOff: [], doubleLines: false };
  const unit = parsed.unit ?? guessUnit(longestSide(parsed.measured));
  const off = parsed.layers.map((l) => l.name).filter((n) => NOT_WALLS.test(n));
  const layersOff = off.length < parsed.layers.length ? off : [];
  const kept = parsed.measured.walls.filter((w) => !w.layer || !layersOff.includes(w.layer));
  const asMetres = toMetres({ ...parsed.measured, walls: kept }, unit).walls;
  return { unit, realLongest: null, layersOff, doubleLines: doubleLineShare(asMetres) >= 0.5 };
}

/** Straight lines found in a picture (already in plan metres) as a drawing to snap the plan's walls to. */
export const parsedFromLines = (lines: readonly { a: Pt; b: Pt }[]): ParsedFloor => ({
  source: 'picture',
  measured: { walls: lines.map((l) => ({ a: l.a, b: l.b })), openings: [], rooms: [], objects: [] },
  unit: 'm',
  layers: [],
  notes: [
    'These are the straight lines found in the picture. Your walls move onto them; nothing is added unless you ask.',
  ],
});
