import type { ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import type { SeriesPlan } from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

// How the person's styling reaches a series: the palette, then the `line`, `area` and `bar` elements (and the rules that match the series' entity), then the series row itself,
// which wins. Pure strings: the renderer pastes them into SVG.

/** The default colours of up to 12 series: the Look's two accents first, then hues that stay readable on dark and light surfaces. */
export const PALETTE: readonly string[] = [
  'var(--ml-accent)',
  'var(--ml-accent2)',
  '#fbbf24',
  '#f472b6',
  '#34d399',
  '#a78bfa',
  '#22d3ee',
  '#fb7185',
  '#a3e635',
  '#f97316',
  '#60a5fa',
  '#e879f9',
];

const defined = (s: ElementStyle): ElementStyle =>
  Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as ElementStyle;
const rowStyle = (p: SeriesPlan): ElementStyle =>
  defined({
    color: p.color,
    width: p.width,
    dash: p.dash,
    glow: p.glow,
    opacity: p.opacity,
    fill: p.fill,
    gradient: p.gradient,
  });

/** The style of a series for one of the elements `line`, `area`, `bar`: element and rules first, the row over them. */
export const seriesStyle = (
  ctx: CardContext,
  element: 'line' | 'area' | 'bar',
  p: SeriesPlan,
): ElementStyle => ({ ...ctx.style(element, p.entity), ...rowStyle(p) });

/** The colour of a series as CSS: its row, else the `bar` (for bars) or `line` element, else the palette. */
export function seriesColor(ctx: CardContext, p: SeriesPlan): string {
  const own =
    p.color ??
    (p.shape === 'bar' ? ctx.style('bar', p.entity).color : undefined) ??
    ctx.style('line', p.entity).color;
  return (own && colorValue(own)) || PALETTE[p.index % PALETTE.length];
}

export type Fill = { opacity: number; gradient: boolean; to?: string; color: string };

/** The fill of an area or a bar: its opacity, whether it fades out (or towards `gradient_to`) and its colour (the series colour unless the element sets one). */
export function fillOf(
  ctx: CardContext,
  element: 'area' | 'bar',
  p: SeriesPlan,
  color: string,
): Fill {
  const s = seriesStyle(ctx, element, p);
  const own = p.color ? undefined : ctx.style(element, p.entity).color;
  return {
    opacity: s.fill ?? (element === 'bar' ? 0.9 : 0.4),
    gradient: s.gradient !== false,
    to: s.gradient_to ? colorValue(s.gradient_to) : undefined,
    color: (own && colorValue(own)) || color,
  };
}

/** The `style` attribute of a series' stroke: colour, width, dash, opacity, and glow at the full tier only (Eco draws no filters). */
export function strokeStyle(
  ctx: CardContext,
  p: SeriesPlan,
  color: string,
  animated: boolean,
): { style: string; dashed: boolean } {
  const s = seriesStyle(ctx, 'line', p);
  const withColor: ElementStyle = {
    ...s,
    color: p.color ?? s.color ?? color,
    glow: animated ? s.glow : undefined,
  };
  return { style: styleToSvg(withColor, { stroke: color }), dashed: !!s.dash };
}

/** A style for text or lines of an element, `labels` underneath: the tick labels use `labels` then their axis element over it. */
export function textStyle(ctx: CardContext, element: string, base = 'labels'): string {
  const own = ctx.style(element);
  const under = base === element ? {} : ctx.style(base);
  const merged: ElementStyle = {
    ...under,
    ...own,
    visible: own.visible === false || under.visible === false ? false : undefined,
  };
  return styleToSvg(merged);
}
