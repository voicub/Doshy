import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type {
  AnnotationGeom,
  ChartScene,
  ThresholdGeom,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { textStyle } from '@/features/lovelace/presentation/chart-style.utils';

// The parts of the chart around the series: grid lines, axis labels and units, threshold lines and zones, annotations. Each is its own element, so each styles on its own.

const r = (n: number): string => (Math.round(n * 10) / 10).toString();

export type GuideOptions = { grid: boolean; gridVertical: boolean; axes: boolean; font: number };

/** Horizontal grid lines at the ticks of the first axis (and vertical ones at the time ticks): one path. */
export function gridSvg(ctx: CardContext, sc: ChartScene, o: GuideOptions): string {
  if (!o.grid || !ctx.visible('grid')) return '';
  const axis = sc.left ?? sc.right;
  const { x, y, w, h } = sc.plot;
  const hor = (axis?.ticks ?? []).map((t) => `M${r(x)} ${r(t.pos)}H${r(x + w)}`).join('');
  const ver = o.gridVertical ? sc.xTicks.map((t) => `M${r(t.x)} ${r(y)}V${r(y + h)}`).join('') : '';
  const style = styleToSvg(ctx.style('grid'));
  return `<path class="ch-grid" d="${hor}${ver}" style="${esc(style)}"/>`;
}

/** The baseline of the time axis (always faint) and the vertical line of an axis (only when the person gave it a width). */
export function axisLinesSvg(ctx: CardContext, sc: ChartScene, o: GuideOptions): string {
  if (!o.axes) return '';
  const { x, y, w, h } = sc.plot;
  const parts: string[] = [];
  const ax = ctx.style('axis_x');
  if (ctx.visible('axis_x'))
    parts.push(
      `<path class="ch-axis" d="M${r(x)} ${r(y + h)}H${r(x + w)}" style="${esc(styleToSvg(ax))}"/>`,
    );
  for (const [axis, el, at] of [
    [sc.left, 'axis_y', x],
    [sc.right, 'axis_y2', x + w],
  ] as const) {
    if (axis && ctx.visible(el) && typeof ctx.style(el).width === 'number')
      parts.push(
        `<path class="ch-axis" d="M${r(at)} ${r(y)}V${r(y + h)}" style="${esc(styleToSvg(ctx.style(el)))}"/>`,
      );
  }
  return parts.join('');
}

/** Tick labels of the time axis and both value axes, and the unit of each value axis above it. */
export function axisLabelsSvg(ctx: CardContext, sc: ChartScene, o: GuideOptions): string {
  if (!o.axes) return '';
  const { x, y, w, h } = sc.plot;
  const parts: string[] = [];
  if (ctx.visible('axis_x') && ctx.visible('labels')) {
    const st = esc(textStyle(ctx, 'axis_x'));
    for (const t of sc.xTicks)
      parts.push(
        `<text class="ch-t" x="${r(t.x)}" y="${r(y + h + o.font + 5)}" text-anchor="${t.anchor}" style="${st}">${esc(t.label)}</text>`,
      );
  }
  for (const [axis, el, at, anchor] of [
    [sc.left, 'axis_y', x - 7, 'end'],
    [sc.right, 'axis_y2', x + w + 7, 'start'],
  ] as const) {
    if (!axis || !ctx.visible(el) || !ctx.visible('labels')) continue;
    const st = esc(textStyle(ctx, el));
    for (const t of axis.ticks)
      parts.push(
        `<text class="ch-t" x="${r(at)}" y="${r(t.pos + o.font * 0.34)}" text-anchor="${anchor}" style="${st}">${esc(t.label)}</text>`,
      );
    if (axis.unit)
      parts.push(
        `<text class="ch-t ch-unit" x="${r(axis.id === 'left' ? x : x + w)}" y="${r(y - 9)}" text-anchor="${axis.id === 'left' ? 'start' : 'end'}" style="${st}">${esc(axis.unit)}</text>`,
      );
  }
  return parts.join('');
}

const lineStyleOf = (
  ctx: CardContext,
  element: 'threshold' | 'annotation',
  row: { color?: string; dash?: string; width?: number },
): string => {
  const s = ctx.style(element);
  return styleToSvg(
    { ...s, color: row.color ?? s.color, dash: row.dash ?? s.dash, width: row.width ?? s.width },
    { stroke: 'var(--ml-accent2)' },
  );
};

/** Zones under the series: the area above or below a threshold shaded. */
export function zonesSvg(
  ctx: CardContext,
  sc: ChartScene,
  items: readonly ThresholdGeom[],
): string {
  if (!ctx.visible('threshold')) return '';
  const { x, y, w, h } = sc.plot;
  return items
    .filter((t) => t.plan.zone !== 'none')
    .map((t) => {
      const color = colorValue(t.plan.zoneColor ?? t.plan.color) || 'var(--ml-accent2)';
      const [from, to] = t.plan.zone === 'above' ? [y, t.y] : [t.y, y + h];
      return `<rect class="ch-zone" x="${r(x)}" y="${r(from)}" width="${r(w)}" height="${r(Math.max(0, to - from))}" style="fill:${color};fill-opacity:${t.plan.zoneOpacity}"/>`;
    })
    .join('');
}

/** Threshold and target lines with their labels (right end, above the line). */
export function thresholdsSvg(
  ctx: CardContext,
  sc: ChartScene,
  items: readonly ThresholdGeom[],
  o: GuideOptions,
): string {
  if (!ctx.visible('threshold')) return '';
  const { x, y, w } = sc.plot;
  const text = textStyle(ctx, 'threshold');
  return items
    .map((t) => {
      const p = t.plan;
      const line = lineStyleOf(ctx, 'threshold', p);
      const color = colorValue(p.color ?? ctx.style('threshold').color) || 'var(--ml-accent2)';
      const above = t.y - o.font > y;
      const label = p.label
        ? `<text class="ch-t ch-th-label" x="${r(x + w - 4)}" y="${r(above ? t.y - 4 : t.y + o.font + 1)}" text-anchor="end" style="${esc(`${text};--dc-c:${color}`)}">${esc(p.label)}</text>`
        : '';
      return `<path class="ch-th" d="M${r(x)} ${r(t.y)}H${r(x + w)}" style="${esc(line)}"/>${label}`;
    })
    .join('');
}

/** Where the text of a marker at `at` goes: to its right, or to its left when that is where more of it fits, then kept inside the plot. */
function beside(
  at: number,
  gap: number,
  text: string | undefined,
  plot: { x: number; w: number },
  font: number,
): { x: number; anchor: 'start' | 'end' } {
  const width = (text?.length ?? 0) * font * 0.6;
  const left = at - gap - plot.x;
  const right = plot.x + plot.w - (at + gap);
  const flip = right < width && left > right;
  const edge = flip ? at - gap : at + gap;
  const from = flip ? edge - width : edge;
  const shift = Math.min(0, plot.x + plot.w - (from + width)) || Math.max(0, plot.x - from);
  return { x: edge + shift, anchor: flip ? 'end' : 'start' };
}

/** Annotations: a vertical marker with its text at the top, a dot with a callout, or a label at a value. */
export function annotationsSvg(
  ctx: CardContext,
  sc: ChartScene,
  items: readonly AnnotationGeom[],
  o: GuideOptions,
): string {
  if (!ctx.visible('annotation')) return '';
  const { x, y, h } = sc.plot;
  const text = textStyle(ctx, 'annotation');
  return items
    .map((a) => {
      const p = a.plan;
      const color = colorValue(p.color ?? ctx.style('annotation').color) || 'var(--ml-accent2)';
      const line = lineStyleOf(ctx, 'annotation', p);
      const tstyle = esc(`${text};--dc-c:${color}`);
      const label = (lx: number, ly: number, anchor: string) =>
        p.text
          ? `<text class="ch-t ch-an-label" x="${r(lx)}" y="${r(ly)}" text-anchor="${anchor}" style="${tstyle}">${esc(p.text)}</text>`
          : '';
      if (a.x !== null && a.y === null) {
        const at = beside(a.x, 5, p.text, sc.plot, o.font);
        return `<path class="ch-an" d="M${r(a.x)} ${r(y)}V${r(y + h)}" style="${esc(line)}"/>${label(at.x, y + o.font + 2, at.anchor)}`;
      }
      if (a.x !== null && a.y !== null) {
        const at = beside(a.x, 9, p.text, sc.plot, o.font);
        return `<circle class="ch-an-dot" cx="${r(a.x)}" cy="${r(a.y)}" r="4.5" style="${esc(`fill:${color};stroke:var(--ml-bg1);stroke-width:1.5`)}"/>${label(at.x, a.y - 8, at.anchor)}`;
      }
      if (a.y !== null)
        return `<path class="ch-an" d="M${r(x)} ${r(a.y)}h6" style="${esc(line)}"/>${label(x + 10, a.y + o.font * 0.34, 'start')}`;
      return '';
    })
    .join('');
}
