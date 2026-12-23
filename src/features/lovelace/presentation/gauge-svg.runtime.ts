import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { attrs, cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import {
  countDecimals,
  displayNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

// Small helpers the gauge renderers share: attributes of an SVG element from an element style, and the value text with its unit.

/** `class` and `style` for an SVG element of the gauge: the element style (colour as `--dc-c`, width, dash, glow), `base` as the default colour, `pre` declarations that the style may override. */
export function svgAt(
  ctx: CardContext,
  id: string,
  cls: string,
  base: string,
  pre = '',
  entityId?: string,
): string {
  const style = [pre, styleToSvg(ctx.style(id, entityId), { stroke: base })]
    .filter(Boolean)
    .join(';');
  return attrs({ class: cx(cls, ctx.anim(id, entityId)), style: style || undefined });
}

/** A stroke width: the element's `width` when it has one, else the default. */
export const widthOf = (
  ctx: CardContext,
  id: string,
  fallback: number,
  entityId?: string,
): number => {
  const w = ctx.style(id, entityId).width;
  return typeof w === 'number' && w >= 0 ? w : fallback;
};

/** The count-up number and unit as tspans (the number counts from what it showed; `data-keep` stops the patch from resetting it). */
export function valueSpans(ctx: CardContext, m: GaugeModel, unitId = 'unit'): string {
  const unit =
    ctx.visible(unitId) && m.unit && m.value !== null && m.text === undefined
      ? `<tspan ${svgAt(ctx, unitId, 'g-unit', 'currentColor')} dx="3">${esc(ctx.render(ctx.style(unitId).text ?? m.unit))}</tspan>`
      : '';
  if (m.valueOverride !== undefined) return `<tspan>${m.valueOverride}</tspan>${unit}`;
  if (m.value === null || m.text !== undefined)
    return `<tspan>${esc(m.gone ? '--' : (m.text ?? '--'))}</tspan>`;
  const dec = countDecimals(m.value, m.decimals);
  const shown = esc(displayNumber(m.value, dec, m.locale));
  if (!m.countUp) return `<tspan>${shown}</tspan>${unit}`;
  return `<tspan data-count="${m.value}" data-dec="${dec}" data-keep>${shown}</tspan>${unit}`;
}

/** The second line under the value (a template, already escaped by the card). */
export function secondaryText(
  ctx: CardContext,
  m: GaugeModel,
  x: number,
  y: number,
  size: number,
): string {
  if (!m.secondary || !ctx.visible('secondary')) return '';
  return `<text x="${x}" y="${y}" ${svgAt(ctx, 'secondary', 'g-sec', 'currentColor', `--fs:${size}px`)}>${m.secondary}</text>`;
}

/** Tell each gauge drawing how much it is shrunk: `--k` is viewBox units per screen px (1 or more when it is drawn small), so the CSS can keep its small text at a readable size on screen. */
export function scaleGaugeText(root: ParentNode): void {
  for (const svg of root.querySelectorAll<SVGSVGElement>('svg.g-svg')) {
    const box = svg.viewBox.baseVal;
    const r = svg.getBoundingClientRect();
    if (!box.width || !r.width || !r.height) continue;
    const scale = Math.min(r.width / box.width, r.height / box.height);
    svg.style.setProperty('--k', String(Math.max(1, 1 / scale)));
  }
}
