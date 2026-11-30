import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  chooseEnergyUnit,
  percentText,
  type EnergyUnitChoice,
} from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  colorValue,
  styleToCss,
  styleToSvg,
} from '@/features/lovelace/domain/lovelace-style.utils';

// The smaller parts of the energy bars card as HTML: the rings, the totals tiles and the comparison chip. Every one is styled through its element so rules and `elements:` apply.

const TWO_PI = Math.PI * 2;
const RING_THICKNESS = 8;

export type RingInput = {
  element: 'ring_self_sufficiency' | 'ring_self_consumption';
  share: number | null;
  /** a CSS colour used when the element sets none */ color: string;
  label: string;
  size: number;
  tip: string;
};

/** A ring that fills to `share` (0..1) with the percent in the middle; "n/a" and an empty ring when there is nothing to measure. */
export function ringHtml(ctx: CardContext, r: RingInput): string {
  if (!ctx.visible(r.element)) return '';
  const s = ctx.style(r.element);
  const thickness = Math.max(2, Math.min(24, s.width ?? RING_THICKNESS));
  const radius = (r.size - thickness) / 2;
  const circ = TWO_PI * radius;
  const share = r.share === null ? 0 : Math.max(0, Math.min(1, r.share));
  const pct = Math.round(share * 100);
  const svgStyle = styleToSvg({ ...s, width: undefined }, { stroke: colorValue(r.color) });
  const numStyle = styleToCss({
    ...s,
    color: undefined,
    opacity: undefined,
    background: undefined,
    glow: undefined,
    border: undefined,
    shadow: undefined,
    padding: undefined,
    radius: undefined,
  });
  const c = (r.size / 2).toFixed(2);
  const number =
    r.share === null
      ? `<span>n/a</span>`
      : `<span data-count="${pct}" data-dec="0">${pct}</span><small>%</small>`;
  return (
    `<div class="es-ring ${ctx.anim(r.element)}" data-tip="${esc(r.tip)}" role="img" aria-label="${esc(`${r.label}: ${r.share === null ? 'not available' : percentText(r.share)}`)}">` +
    `<svg width="${r.size}" height="${r.size}" viewBox="0 0 ${r.size} ${r.size}" style="${esc(svgStyle)}">` +
    `<circle class="es-ring-track" cx="${c}" cy="${c}" r="${radius.toFixed(2)}" stroke-width="${thickness}"/>` +
    `<circle class="es-ring-arc" cx="${c}" cy="${c}" r="${radius.toFixed(2)}" stroke-width="${thickness}" ${s.dash ? '' : `stroke-dasharray="${circ.toFixed(2)}"`} style="--es-circ:${circ.toFixed(2)};stroke-dashoffset:${(circ * (1 - share)).toFixed(2)}"/>` +
    `</svg>` +
    `<div class="es-ring-num" style="height:${r.size}px;font-size:${Math.round(r.size * 0.27)}px;${esc(numStyle)}">${number}</div>` +
    `<div class="es-ring-label">${ctx.text(r.element, r.label)}</div></div>`
  );
}

export type TileInput = {
  element: 'total' | 'cost' | 'co2';
  label: string;
  /** CSS colour of the dot, or '' for none */ color: string;
  /** a number already in `unit`, or null to show `plain` */ value: number | null;
  unit?: string;
  plain?: string;
  decimals?: number;
  tip?: string;
  icon?: string;
};

/** One figure with its label: `Solar 12.4 kWh`. */
export function tileHtml(ctx: CardContext, t: TileInput): string {
  if (!ctx.visible(t.element)) return '';
  const dec =
    t.decimals ??
    (t.value !== null && Math.abs(t.value) >= 100
      ? 0
      : t.value !== null && Math.abs(t.value) >= 10
        ? 1
        : 2);
  const num =
    t.value === null
      ? esc(t.plain ?? '')
      : `<span data-count="${t.value}" data-dec="${dec}">${esc(String(+t.value.toFixed(dec)))}</span>${t.unit ? `<span class="es-unit">${esc(t.unit)}</span>` : ''}`;
  const mark = t.icon
    ? `<ha-icon icon="${esc(t.icon)}" class="es-tile-ic" style="--mdc-icon-size:14px"></ha-icon>`
    : t.color
      ? `<span class="es-dot" style="--dc-c:${esc(t.color)}"></span>`
      : '';
  return `<div ${ctx.at(t.element, 'es-tile dc-tile')}${t.tip ? ` data-tip="${esc(t.tip)}"` : ''}><div class="es-tile-l">${mark}<span class="dc-label">${ctx.text(t.element, t.label)}</span></div><div class="dc-value es-tile-v">${num}</div></div>`;
}

/** The energy in a unit chosen for the value, as the number and the unit text for a tile. */
export function energyParts(
  kwh: number,
  choice: EnergyUnitChoice,
): { value: number; unit: string } {
  const { unit, perUnit } = chooseEnergyUnit(kwh, choice);
  return { value: kwh / perUnit, unit };
}

export type DeltaInput = { pct: number; good: boolean; unitName: string; tip: string };

const ARROW_UP =
  '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2l4 6H2z" fill="currentColor"/></svg>';
const ARROW_DOWN =
  '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10L2 4h8z" fill="currentColor"/></svg>';

/** The chip that compares with the previous period: an arrow, the percent and the unit name; green when the change is good news, red when not. */
export function deltaHtml(ctx: CardContext, d: DeltaInput, text: string): string {
  if (!ctx.visible('delta')) return '';
  const flat = Math.abs(d.pct) < 0.5;
  const cls = flat ? '' : d.good ? 'good' : 'bad';
  return `<span ${ctx.at('delta', `es-chip ${cls}`)} data-tip="${esc(d.tip)}">${flat ? '' : d.pct > 0 ? ARROW_UP : ARROW_DOWN}${ctx.text('delta', `${text} vs previous ${d.unitName}`)}</span>`;
}
