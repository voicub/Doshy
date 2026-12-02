// Reads GeoJSON (FeatureCollection, Feature, a bare geometry or a GeometryCollection) into measured walls and named rooms. Polygon rings (outer and holes) and lines
// become wall edges. Longitude/latitude files are projected to metres around their centre; anything else is taken as projected metres. Pure, never throws.
import { isRecord } from '@/core/utils/guards.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { MAX_FLOOR_FILE_BYTES, MAX_WALLS, failParse } from './floor-import.model';
import type { MRoom, MWall, ParseResult } from './floor-import.model';
import { wallsOfRun } from './import-geom.utils';

const EARTH_RADIUS_M = 6371008.8;
const MAX_COORDINATES = 200000;
const MAX_DEPTH = 8;
const MAX_NAME = 80;
const SITE_SPAN_M = 500;
const DEFAULT_LAYER = 'footprint';
const DEG = Math.PI / 180;

type Ring = { pts: Pt[]; closed: boolean; layer: string; room?: string };
type Scan = { rings: Ring[]; coordinates: number; ignored: boolean; truncated: boolean };
type Meta = { layer: string; room?: string };

function cleanName(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().slice(0, MAX_NAME);
  return t || undefined;
}

function metaOf(properties: unknown, inherited: Meta): Meta {
  if (!isRecord(properties)) return inherited;
  return {
    layer:
      cleanName(properties.layer) ??
      cleanName(properties.level) ??
      cleanName(properties.building) ??
      DEFAULT_LAYER,
    room: cleanName(properties.name) ?? cleanName(properties.room) ?? cleanName(properties.ref),
  };
}

function position(v: unknown): Pt | null {
  if (!Array.isArray(v) || typeof v[0] !== 'number' || typeof v[1] !== 'number') return null;
  return Number.isFinite(v[0]) && Number.isFinite(v[1]) ? { x: v[0], y: v[1] } : null;
}

function positions(v: unknown, scan: Scan): Pt[] {
  if (!Array.isArray(v)) return [];
  const out: Pt[] = [];
  for (const c of v) {
    if (scan.coordinates >= MAX_COORDINATES) {
      scan.truncated = true;
      break;
    }
    scan.coordinates++;
    const p = position(c);
    if (p) out.push(p);
  }
  return out;
}

function addPolygon(rings: unknown, meta: Meta, scan: Scan) {
  if (!Array.isArray(rings)) return;
  rings.forEach((r, i) => {
    const pts = positions(r, scan);
    const last = pts[pts.length - 1];
    if (pts.length > 1 && last.x === pts[0].x && last.y === pts[0].y) pts.pop();
    if (pts.length >= 3)
      scan.rings.push({
        pts,
        closed: true,
        layer: meta.layer,
        room: i === 0 ? meta.room : undefined,
      });
  });
}

function addLine(line: unknown, meta: Meta, scan: Scan) {
  const pts = positions(line, scan);
  if (pts.length >= 2) scan.rings.push({ pts, closed: false, layer: meta.layer });
}

function walk(node: unknown, meta: Meta, depth: number, scan: Scan) {
  if (!isRecord(node) || depth > MAX_DEPTH) return;
  switch (node.type) {
    case 'FeatureCollection':
      if (Array.isArray(node.features))
        for (const f of node.features) walk(f, meta, depth + 1, scan);
      return;
    case 'Feature':
      walk(node.geometry, metaOf(node.properties, meta), depth + 1, scan);
      return;
    case 'GeometryCollection':
      if (Array.isArray(node.geometries))
        for (const g of node.geometries) walk(g, meta, depth + 1, scan);
      return;
    case 'Polygon':
      addPolygon(node.coordinates, meta, scan);
      return;
    case 'MultiPolygon':
      if (Array.isArray(node.coordinates))
        for (const p of node.coordinates) addPolygon(p, meta, scan);
      return;
    case 'LineString':
      addLine(node.coordinates, meta, scan);
      return;
    case 'MultiLineString':
      if (Array.isArray(node.coordinates)) for (const l of node.coordinates) addLine(l, meta, scan);
      return;
    default:
      scan.ignored = true;
  }
}

/** Plan coordinates in metres (y down, so up is north). Degrees are projected around the centre of all points. */
function project(rings: Ring[]): { project: (p: Pt) => Pt; degrees: boolean } {
  let [lonSum, latSum, n, degrees] = [0, 0, 0, true];
  for (const r of rings)
    for (const p of r.pts) {
      lonSum += p.x;
      latSum += p.y;
      n++;
      if (Math.abs(p.x) > 180 || Math.abs(p.y) > 90) degrees = false;
    }
  if (!degrees) return { project: (p) => ({ x: p.x, y: -p.y }), degrees };
  const [lon0, lat0] = [lonSum / n, latSum / n];
  const kx = EARTH_RADIUS_M * Math.cos(lat0 * DEG) * DEG;
  const ky = EARTH_RADIUS_M * DEG;
  return { project: (p) => ({ x: (p.x - lon0) * kx, y: -(p.y - lat0) * ky }), degrees };
}

function span(walls: MWall[]): number {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const w of walls)
    for (const p of [w.a, w.b])
      [x0, y0, x1, y1] = [
        Math.min(x0, p.x),
        Math.min(y0, p.y),
        Math.max(x1, p.x),
        Math.max(y1, p.y),
      ];
  return Math.max(x1 - x0, y1 - y0);
}

export function parseGeoJson(text: string): ParseResult {
  if (text.length > MAX_FLOOR_FILE_BYTES)
    return failParse('This file is too large to read. Try a smaller area.');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failParse('This file is not valid GeoJSON. It could not be read as a list of shapes.');
  }
  const scan: Scan = { rings: [], coordinates: 0, ignored: false, truncated: false };
  walk(json, { layer: DEFAULT_LAYER }, 0, scan);
  if (!scan.rings.length)
    return failParse('This GeoJSON has no outlines (polygons or lines) to import.');

  const { project: toPlan, degrees } = project(scan.rings);
  const walls: MWall[] = [];
  const rooms: MRoom[] = [];
  for (const r of scan.rings) {
    const pts = r.pts.map(toPlan);
    if (r.room) rooms.push({ poly: pts, name: r.room });
    for (const w of wallsOfRun(pts, r.closed, r.layer)) walls.push(w);
  }
  const kept = walls.slice(0, MAX_WALLS);

  const counts = new Map<string, number>();
  for (const w of kept)
    counts.set(w.layer ?? DEFAULT_LAYER, (counts.get(w.layer ?? DEFAULT_LAYER) ?? 0) + 1);

  const notes: string[] = [];
  if (!degrees)
    notes.push('The coordinates look like metres (a projected map), so they were used as metres.');
  if (scan.ignored)
    notes.push(
      'Points and other shapes in the file were left out; only outlines and lines are imported.',
    );
  if (scan.truncated || kept.length < walls.length)
    notes.push('The file is very large, so only the first part of it was read.');
  if (span(kept) > SITE_SPAN_M)
    notes.push(
      'This looks like a whole site or street, not one flat. Zoom in on one building or pick fewer layers.',
    );

  return {
    ok: true,
    parsed: {
      source: 'geojson',
      measured: { walls: kept, openings: [], rooms, objects: [] },
      unit: 'm',
      layers: [...counts].map(([name, n]) => ({ name, walls: n })),
      notes,
    },
  };
}
