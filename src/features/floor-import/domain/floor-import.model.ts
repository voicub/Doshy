// What every floor plan file (DXF, SVG, GeoJSON, RoomPlan JSON) is turned into before it touches the plan: measured geometry in the file's own units,
// on the plan's axes (x to the right, y down), with no origin or scale chosen yet. Pure types shared by the parsers, the cleaner and the import builder.
import type { Pt } from '@/features/plans/domain/plan.model';

/** The length units a file can use. `px` is a CSS pixel (1/96 inch), the usual SVG unit. */
export type LengthUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft' | 'px';

/** A wall line. `layer` is the CAD layer (or the SVG group id) it came from, so a person can switch layers off. */
export type MWall = { a: Pt; b: Pt; layer?: string };

/** A door or window found in the file: its centre, its width, and the direction of the wall it sits in (radians, optional). The wall it belongs to is found later. */
export type MOpening = {
  at: Pt;
  width: number;
  type: 'door' | 'window';
  sill?: number;
  height?: number;
  angle?: number;
  layer?: string;
};

/** A room outline (a closed ring of at least three points), with the name the file gave it, if any. */
export type MRoom = { poly: Pt[]; name?: string };

/** A piece of furniture or an appliance: a catalog kind id, its centre, turn (degrees clockwise on the plan) and size. Sizes are in the same unit as the coordinates. */
export type MObject = {
  kind: string;
  at: Pt;
  rot: number;
  w: number;
  d: number;
  h: number;
  elev?: number;
  label?: string;
};

export type Measured = {
  walls: MWall[];
  openings: MOpening[];
  rooms: MRoom[];
  objects: MObject[];
};

export type FloorSource = 'dxf' | 'svg' | 'geojson' | 'roomplan' | 'picture';

/**
 * A file read, ready to preview. `unit`: what the file says its coordinates are in (null when it does not say: the person picks). `layers`: the layer names found,
 * with how many walls each holds. `notes`: plain-word things the person should know ("3 curves were drawn as straight pieces", "story 1 was left out").
 */
export type ParsedFloor = {
  source: FloorSource;
  measured: Measured;
  unit: LengthUnit | null;
  layers: { name: string; walls: number }[];
  notes: string[];
};

export type ParseResult = { ok: true; parsed: ParsedFloor } | { ok: false; message: string };

export const failParse = (message: string): ParseResult => ({ ok: false, message });

/** Largest file text the parsers read (a floor plan DXF is a few MB at most). */
export const MAX_FLOOR_FILE_BYTES = 25 * 1024 * 1024;
/** More wall lines than this in one file is a map of a town or a 3D drawing, not a flat. */
export const MAX_WALLS = 20000;

/** Why a PDF is refused: a browser can show a PDF but has no way to draw its page onto a canvas, and Doshy bundles no PDF reader (a new dependency). */
export const PDF_EXPLAINED =
  'PDF files cannot be opened here: a browser can show a PDF but cannot hand its page to Doshy, and Doshy bundles no PDF reader. Export the page as a PNG or JPG (any PDF viewer can do it) and use that as a picture, or export the drawing as DXF or SVG from your CAD program.';
