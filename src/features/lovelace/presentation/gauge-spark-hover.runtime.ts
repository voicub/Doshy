import {
  nearestMark,
  type SparkGeometry,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';

// What a sparkline needs from the DOM: its real pixel size (the card draws at that size) and a crosshair with a tooltip that follows the pointer or a finger.

export type Size = { w: number; h: number };
const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE_SLOP = 2;

/** Read the real size of every `[data-spark]` box; returns true when one differs from the size it was drawn at (the card should paint once more). */
export function measureSparks(root: ParentNode, sizes: Map<string, Size>): boolean {
  let changed = false;
  for (const el of root.querySelectorAll<SVGElement>('svg[data-spark]')) {
    const key = el.dataset.spark ?? '';
    const w = Math.round(el.clientWidth || el.getBoundingClientRect().width);
    const h = Math.round(el.clientHeight || el.getBoundingClientRect().height);
    if (!w || !h) continue;
    const drawn = { w: Number(el.dataset.w), h: Number(el.dataset.h) };
    const known = sizes.get(key);
    if (!known || Math.abs(known.w - w) > SIZE_SLOP || Math.abs(known.h - h) > SIZE_SLOP)
      sizes.set(key, { w, h });
    if (Math.abs(drawn.w - w) > SIZE_SLOP || Math.abs(drawn.h - h) > SIZE_SLOP) changed = true;
  }
  return changed;
}

export type HoverTarget = { geo: SparkGeometry; text: (index: number) => string; color?: string };

/** The crosshair: move or draw a vertical line and a dot at the nearest point of the series under the pointer. Returns the text for the tooltip, or null off a graph. */
export function hoverSpark(
  e: PointerEvent,
  targets: ReadonlyMap<string, HoverTarget>,
): { text: string; color?: string } | null {
  const svg = (e.target as Element | null)?.closest<SVGSVGElement>('svg[data-spark]');
  if (!svg) return null;
  const t = targets.get(svg.dataset.spark ?? '');
  if (!t?.geo.marks.length) return null;
  const r = svg.getBoundingClientRect();
  const vbW = Number(svg.dataset.w) || r.width;
  const i = nearestMark(t.geo.marks, ((e.clientX - r.left) / (r.width || 1)) * vbW);
  const m = t.geo.marks[i];
  if (!m) return null;
  let line = svg.querySelector<SVGLineElement>('.sp-cross');
  let dot = svg.querySelector<SVGCircleElement>('.sp-cursor');
  if (!line) {
    line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('class', 'sp-cross');
    dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('class', 'sp-cursor');
    dot.setAttribute('r', '3.5');
    svg.append(line, dot);
  }
  const vbH = Number(svg.dataset.h) || r.height;
  line.setAttribute('x1', String(m.x));
  line.setAttribute('x2', String(m.x));
  line.setAttribute('y1', '0');
  line.setAttribute('y2', String(vbH));
  dot?.setAttribute('cx', String(m.x));
  dot?.setAttribute('cy', String(m.y));
  return { text: t.text(i), color: t.color };
}

/** Remove the crosshair of every graph. */
export function clearSparkHover(root: ParentNode): void {
  root.querySelectorAll('.sp-cross, .sp-cursor').forEach((n) => n.remove());
}
