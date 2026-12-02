// Reads an SVG into measured walls (every shape outline) on the plan's axes. There is no DOM in the domain layer, so this is a small linear tag scanner. Pure; bad input returns a plain message, never throws.
import type { Pt } from '@/features/plans/domain/plan.model';
import { ID, at, mul, type Mat } from '@/features/floor-import/domain/affine.utils';
import { parseTransform } from '@/features/floor-import/domain/svg-transform.utils';
import {
  MAX_WALLS,
  failParse,
  type LengthUnit,
  type MWall,
  type ParseResult,
} from '@/features/floor-import/domain/floor-import.model';
import { wallsOfRun } from '@/features/floor-import/domain/import-geom.utils';
import { unitOfSuffix } from '@/features/floor-import/domain/import-units.utils';
import { pathRuns, type Run } from '@/features/floor-import/domain/svg-path.utils';

type Level = { name: string; m: Mat; layer: string | undefined; skip: boolean };
type Attrs = Map<string, string>;

const MAX_DEPTH = 64;
const MAX_PATH_CHARS = 2 * 1024 * 1024;
const DEFAULT_LAYER = 'Drawing';
// Subtrees that draw nothing of the plan itself (templates, clips, styles, labels).
const SKIP_TAGS = new Set([
  'defs',
  'symbol',
  'clipPath',
  'mask',
  'pattern',
  'style',
  'metadata',
  'text',
  'title',
  'desc',
  'script',
]);
const VECTOR = /<(line|polyline|polygon|rect|path)[\s/>]/;
const TOO_MANY = `This drawing has too many lines for a floor plan (over ${MAX_WALLS}). Export only the walls and try again.`;

/** True when the SVG draws with lines or outlines (so it can be used as a drawing), not only as an embedded picture. */
export const svgLooksVector = (text: string): boolean => VECTOR.test(text);

/** Attributes of a tag body (the text between `<name` and `>`), scanned by hand so a long odd value cannot make it slow. */
function readAttrs(body: string, from: number): Attrs {
  const attrs: Attrs = new Map();
  let i = from;
  const n = body.length;
  while (i < n) {
    while (i < n && /[\s/]/.test(body[i])) i++;
    const start = i;
    while (i < n && !/[\s=/]/.test(body[i])) i++;
    const name = body.slice(start, i);
    while (i < n && /\s/.test(body[i])) i++;
    if (body[i] !== '=') continue;
    i++;
    while (i < n && /\s/.test(body[i])) i++;
    const quote = body[i];
    if (quote !== '"' && quote !== "'") {
      while (i < n && !/\s/.test(body[i])) i++;
      continue;
    }
    const end = body.indexOf(quote, i + 1);
    if (end < 0) break;
    if (name) attrs.set(name, body.slice(i + 1, end));
    i = end + 1;
  }
  return attrs;
}

const len = (v: string | undefined): number => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : 0;
};

function pointList(v: string | undefined): Pt[] {
  const nums = (v ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
  return pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

type Sizing = { scale: number; unit: LengthUnit | null; note: string | null };

/** The unit of the drawing's coordinates, and the factor that turns the file's user units into that unit. */
function sizingOf(attrs: Attrs): Sizing {
  const vb = (attrs.get('viewBox') ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const vbWidth = vb.length === 4 && vb[2] > 0 ? vb[2] : 0;
  const w = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(
    (attrs.get('width') ?? '').slice(0, 40),
  );
  const suffix = w?.[2].toLowerCase() ?? '';
  if (suffix === 'pt' || suffix === 'pc')
    return {
      scale: 1,
      unit: null,
      note: 'This SVG is sized in points, so the unit was not set. Pick the unit the plan was drawn in.',
    };
  const unit = unitOfSuffix(suffix);
  if (unit && w) {
    const width = Number(w[1]);
    const scale = vbWidth && width > 0 ? width / vbWidth : 1;
    return { scale, unit, note: null };
  }
  return {
    scale: 1,
    unit: 'px',
    note: 'This SVG does not say what units it uses, so screen pixels were assumed. Check the size in the preview.',
  };
}

/** Index just past the `>` that closes the tag opening at `i` (quotes may hold a `>`), or -1 when the file ends first. */
function tagEnd(text: string, i: number): number {
  let quote = '';
  for (let j = i + 1; j < text.length; j++) {
    const c = text[j];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return j + 1;
  }
  return -1;
}

const skipPast = (text: string, i: number, close: string): number => {
  const k = text.indexOf(close, i);
  return k < 0 ? -1 : k + close.length;
};

type State = {
  walls: MWall[];
  perLayer: Map<string, number>;
  curves: number;
  round: number;
  uses: number;
  pathChars: number;
};

function emit(st: State, runs: readonly Run[], m: Mat, layer: string): void {
  for (const run of runs) {
    const pts = run.pts.map((p) => at(m, p));
    if (pts.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) continue;
    for (const w of wallsOfRun(pts, run.closed, layer)) {
      if (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) < 1e-9) continue;
      st.walls.push(w);
      st.perLayer.set(layer, (st.perLayer.get(layer) ?? 0) + 1);
    }
  }
}

function shapeRuns(name: string, a: Attrs, st: State): Run[] {
  if (name === 'line')
    return [
      {
        pts: [
          { x: len(a.get('x1')), y: len(a.get('y1')) },
          { x: len(a.get('x2')), y: len(a.get('y2')) },
        ],
        closed: false,
      },
    ];
  if (name === 'polyline' || name === 'polygon')
    return [{ pts: pointList(a.get('points')), closed: name === 'polygon' }];
  if (name === 'rect') {
    const [x, y, w, h] = [
      len(a.get('x')),
      len(a.get('y')),
      len(a.get('width')),
      len(a.get('height')),
    ];
    if (!(w > 0 && h > 0)) return [];
    return [
      {
        pts: [
          { x, y },
          { x: x + w, y },
          { x: x + w, y: y + h },
          { x, y: y + h },
        ],
        closed: true,
      },
    ];
  }
  if (name === 'path') {
    const d = a.get('d') ?? '';
    st.pathChars += d.length;
    if (st.pathChars > MAX_PATH_CHARS) return [];
    const r = pathRuns(d);
    st.curves += r.curves;
    return r.runs;
  }
  if (name === 'circle' || name === 'ellipse') st.round++;
  else if (name === 'use') st.uses++;
  return [];
}

export function parseSvg(text: string): ParseResult {
  if (/<!ENTITY/i.test(text) || /<!DOCTYPE[^>]*\[/i.test(text))
    return failParse(
      'This SVG uses a feature that is not safe to read (custom entities). Export it again as a plain SVG and try again.',
    );
  const st: State = { walls: [], perLayer: new Map(), curves: 0, round: 0, uses: 0, pathChars: 0 };
  const stack: Level[] = [{ name: '', m: ID, layer: undefined, skip: false }];
  let sizing: Sizing | null = null;
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt < 0) break;
    let next: number;
    if (text.startsWith('<!--', lt)) next = skipPast(text, lt + 4, '-->');
    else if (text.startsWith('<![CDATA[', lt)) next = skipPast(text, lt + 9, ']]>');
    else if (text.startsWith('<?', lt)) next = skipPast(text, lt + 2, '?>');
    else next = tagEnd(text, lt);
    if (next < 0) break;
    i = next;
    const body = text.slice(lt + 1, next - 1);
    if (body[0] === '!' || body[0] === '?') continue;
    if (body[0] === '/') {
      if (stack.length > 1 && stack[stack.length - 1].name === body.slice(1).trim()) stack.pop();
      continue;
    }
    const selfClosing = body.endsWith('/');
    let nameEnd = 0;
    while (nameEnd < body.length && !/[\s/]/.test(body[nameEnd])) nameEnd++;
    const name = body.slice(0, nameEnd);
    const attrs = readAttrs(body, nameEnd);
    const parent = stack[stack.length - 1];
    const hidden =
      attrs.get('display') === 'none' || /display\s*:\s*none/.test(attrs.get('style') ?? '');
    const skip = parent.skip || hidden || SKIP_TAGS.has(name);
    let m = mul(parent.m, parseTransform(attrs.get('transform')));
    if (name === 'svg' && !sizing && !skip) {
      sizing = sizingOf(attrs);
      m = mul({ ...ID, a: sizing.scale, d: sizing.scale }, m);
    }
    const label = name === 'g' ? (attrs.get('id') ?? attrs.get('inkscape:label')) : undefined;
    const level: Level = { name, m, layer: label || parent.layer, skip };
    if (!skip) {
      emit(st, shapeRuns(name, attrs, st), m, level.layer ?? DEFAULT_LAYER);
      if (st.walls.length > MAX_WALLS) return failParse(TOO_MANY);
      if (st.pathChars > MAX_PATH_CHARS)
        return failParse(
          'This SVG has too much detail to read. Export a simpler plan with only the walls and try again.',
        );
    }
    if (selfClosing) continue;
    if (stack.length >= MAX_DEPTH)
      return failParse(
        'This SVG is nested too deeply to read. Export it again with the groups flattened and try again.',
      );
    stack.push(level);
  }
  if (!st.walls.length)
    return failParse(
      'No lines or shapes were found in this SVG. Export the plan with the walls as lines or outlines (not as a picture) and try again.',
    );

  const notes: string[] = [];
  const size = sizing ?? sizingOf(new Map());
  if (size.note) notes.push(size.note);
  if (st.curves) notes.push(`${st.curves} curves were drawn as straight pieces.`);
  if (st.round) notes.push(`${st.round} circles and ellipses were skipped.`);
  if (st.uses) notes.push(`${st.uses} reused symbols were skipped.`);
  const layers = [...st.perLayer].map(([layerName, walls]) => ({ name: layerName, walls }));
  return {
    ok: true,
    parsed: {
      source: 'svg',
      measured: { walls: st.walls, openings: [], rooms: [], objects: [] },
      unit: size.unit,
      layers,
      notes,
    },
  };
}
