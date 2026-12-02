// Reads an ASCII DXF into measured walls and openings in the plan's axes (y down, the file's own units). Pure and linear in the file size; bad input returns a plain message, never throws.
import type { Pt } from '@/features/plans/domain/plan.model';
import {
  MAX_WALLS,
  failParse,
  type MOpening,
  type MWall,
  type ParseResult,
} from '@/features/floor-import/domain/floor-import.model';
import {
  arcPoints,
  bulgePoints,
  wallsOfRun,
} from '@/features/floor-import/domain/import-geom.utils';
import { ID, at, mul, type Mat } from '@/features/floor-import/domain/affine.utils';
import {
  readDxf,
  num,
  str,
  type Ent,
  type Parsed,
} from '@/features/floor-import/domain/dxf-read.utils';

const RAD = Math.PI / 180;
const MAX_BLOCK_DEPTH = 3;
// Stops a block that inserts blocks that insert blocks from running away; far above any real flat.
const MAX_STEPS = 2_000_000;
const DOOR = /door|(^|[^a-z])dr($|[^a-z])|porte|(^|[^a-z])(tur|tür|usa|uşa)|puerta|porta/i;
const WINDOW =
  /window|(^|[^a-z])win($|[^a-z])|fenster|fenetre|fenêtre|ventana|finestra|fereastra|geam|(^|[^a-z])fen($|[^a-z])/i;
const NOISE_LAYER = /dim|text|hatch|grid|furn|mobil|defpoints|title|border|annot/i;
const SKIPPED_TYPES = new Set(['SPLINE', 'ELLIPSE', 'HATCH', 'TEXT', 'MTEXT', 'DIMENSION']);

const TOO_MANY = `This drawing has too many lines for a floor plan (over ${MAX_WALLS}). Export only the walls layer and try again.`;

function insertMat(e: Ent, base: Pt): Mat | null {
  const sx = num(e.d, 41, 1);
  const sy = num(e.d, 42, 1);
  if (!sx || !sy) return null;
  const rot = num(e.d, 50) * RAD;
  const [cos, sin] = [Math.cos(rot), Math.sin(rot)];
  const m = {
    a: sx * cos,
    b: sx * sin,
    c: -sy * sin,
    d: sy * cos,
    e: num(e.d, 10),
    f: num(e.d, 20),
  };
  return { ...m, e: m.e - (m.a * base.x + m.c * base.y), f: m.f - (m.b * base.x + m.d * base.y) };
}

type Vertex = { p: Pt; b: number };

function bulgeRun(vs: Vertex[], closed: boolean): Pt[] {
  const out: Pt[] = [];
  const n = closed && vs.length > 2 ? vs.length : vs.length - 1;
  for (let i = 0; i < n; i++) {
    const seg = bulgePoints(vs[i].p, vs[(i + 1) % vs.length].p, vs[i].b);
    out.push(...(i === 0 ? seg : seg.slice(1)));
  }
  return out;
}

/** The point runs one entity draws, in its own coordinates (y up). Closed shapes already repeat their first point at the end. */
function runsOf(e: Ent): Pt[][] {
  switch (e.type) {
    case 'LINE':
      return [
        [
          { x: num(e.d, 10), y: num(e.d, 20) },
          { x: num(e.d, 11), y: num(e.d, 21) },
        ],
      ];
    case 'LWPOLYLINE': {
      const vs: Vertex[] = [];
      for (const [c, v] of e.d) {
        const n = Number(v);
        if (c === 10) vs.push({ p: { x: n, y: 0 }, b: 0 });
        else if (c === 20 && vs.length) vs[vs.length - 1].p.y = n;
        else if (c === 42 && vs.length) vs[vs.length - 1].b = n;
      }
      return [bulgeRun(vs, (num(e.d, 70) & 1) === 1)];
    }
    case 'POLYLINE': {
      if (num(e.d, 70) & (16 | 64)) return [];
      const vs = e.verts
        .filter((v) => !(num(v, 70) & 16))
        .map((v) => ({ p: { x: num(v, 10), y: num(v, 20) }, b: num(v, 42) }));
      return [bulgeRun(vs, (num(e.d, 70) & 1) === 1)];
    }
    case 'ARC': {
      const r = num(e.d, 40);
      if (!(r > 0)) return [];
      const a0 = num(e.d, 50) * RAD;
      let a1 = num(e.d, 51) * RAD;
      if (a1 <= a0) a1 += 2 * Math.PI;
      return [arcPoints({ x: num(e.d, 10), y: num(e.d, 20) }, r, a0, a1)];
    }
    default:
      return [];
  }
}

type Ctx = Parsed & {
  walls: MWall[];
  openings: MOpening[];
  perLayer: Map<string, number>;
  steps: number;
  over: boolean;
  skipped: number;
  circles: number;
};

function bboxOf(ents: readonly Ent[], m: Mat, depth: number, ctx: Ctx, box: number[]): void {
  for (const e of ents) {
    if (++ctx.steps > MAX_STEPS) return;
    const pts =
      e.type === 'INSERT'
        ? []
        : runsOf(e)
            .flat()
            .map((p) => at(m, p));
    for (const p of pts) {
      box[0] = Math.min(box[0], p.x);
      box[1] = Math.min(box[1], p.y);
      box[2] = Math.max(box[2], p.x);
      box[3] = Math.max(box[3], p.y);
    }
    const inner = e.type === 'INSERT' ? ctx.blocks.get(str(e.d, 2)) : undefined;
    const im = inner && depth < MAX_BLOCK_DEPTH ? insertMat(e, inner.base) : null;
    if (inner && im) bboxOf(inner.ents, mul(m, im), depth + 1, ctx, box);
  }
}

function emitRun(pts: Pt[], m: Mat, layer: string, ctx: Ctx): void {
  const flat = pts.map((p) => {
    const q = at(m, p);
    return { x: q.x, y: 0 - q.y };
  });
  if (flat.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;
  for (const w of wallsOfRun(flat, false, layer)) {
    if (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) < 1e-9) continue;
    ctx.walls.push(w);
    ctx.perLayer.set(layer, (ctx.perLayer.get(layer) ?? 0) + 1);
  }
  if (ctx.walls.length > MAX_WALLS) ctx.over = true;
}

function emitInsert(e: Ent, m: Mat, layer: string, depth: number, ctx: Ctx): void {
  const name = str(e.d, 2);
  const block = ctx.blocks.get(name);
  if (!block || name.startsWith('*')) return;
  const im = insertMat(e, block.base);
  if (!im) return;
  const full = mul(m, im);
  const kind =
    DOOR.test(name) || DOOR.test(layer)
      ? 'door'
      : WINDOW.test(name) || WINDOW.test(layer)
        ? 'window'
        : null;
  if (kind) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    bboxOf(block.ents, ID, depth + 1, ctx, box);
    if (box[0] > box[2]) return;
    const width = Math.max(
      (box[2] - box[0]) * Math.hypot(full.a, full.b),
      (box[3] - box[1]) * Math.hypot(full.c, full.d),
    );
    const c = at(full, { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 });
    if (width > 0 && Number.isFinite(width) && Number.isFinite(c.x) && Number.isFinite(c.y))
      ctx.openings.push({
        at: { x: c.x, y: 0 - c.y },
        width,
        type: kind,
        angle: -Math.atan2(full.b, full.a),
        layer,
      });
    return;
  }
  if (depth < MAX_BLOCK_DEPTH) emitEnts(block.ents, full, layer, depth + 1, ctx);
}

function emitEnts(
  ents: readonly Ent[],
  m: Mat,
  insertLayer: string | null,
  depth: number,
  ctx: Ctx,
): void {
  for (const e of ents) {
    if (ctx.over || ++ctx.steps > MAX_STEPS) {
      ctx.over = true;
      return;
    }
    // Inside a block, layer 0 means "whatever layer the block was inserted on".
    const layer = insertLayer !== null && e.layer === '0' ? insertLayer : e.layer;
    if (ctx.hidden.has(layer)) continue;
    if (e.type === 'INSERT') emitInsert(e, m, layer, depth, ctx);
    else if (e.type === 'CIRCLE') ctx.circles += depth === 0 ? 1 : 0;
    else if (SKIPPED_TYPES.has(e.type)) ctx.skipped += depth === 0 ? 1 : 0;
    else for (const run of runsOf(e)) emitRun(run, m, layer, ctx);
  }
}

export function parseDxf(text: string): ParseResult {
  if (text.startsWith('AutoCAD Binary DXF'))
    return failParse(
      'This is a binary DXF. In your CAD program save it as an ASCII DXF (or as a 2010 or older version) and try again.',
    );
  const read = readDxf(text);
  if (!read)
    return failParse(
      'This file does not look like a DXF drawing. Check that you picked the right file.',
    );
  const ctx: Ctx = {
    ...read,
    walls: [],
    openings: [],
    perLayer: new Map(),
    steps: 0,
    over: false,
    skipped: 0,
    circles: 0,
  };
  emitEnts(read.ents, ID, null, 0, ctx);
  if (ctx.over) return failParse(TOO_MANY);
  if (!ctx.walls.length)
    return failParse(
      'No lines were found in this DXF. Check that the walls are drawn as lines or polylines in model space.',
    );

  const notes: string[] = [];
  if (ctx.skipped) notes.push(`${ctx.skipped} curves, hatches and labels were skipped.`);
  if (ctx.circles) notes.push(`${ctx.circles} circles were skipped.`);
  const layers = [...ctx.perLayer].map(([name, walls]) => ({ name, walls }));
  const noisy = layers.filter((l) => NOISE_LAYER.test(l.name)).map((l) => l.name);
  if (noisy.length)
    notes.push(
      `Some layers look like furniture, labels or dimensions (${noisy.slice(0, 3).join(', ')}). They start switched off under Layers to use; switch them on if they hold walls.`,
    );
  return {
    ok: true,
    parsed: {
      source: 'dxf',
      measured: { walls: ctx.walls, openings: ctx.openings, rooms: [], objects: [] },
      unit: read.unit,
      layers,
      notes,
    },
  };
}
