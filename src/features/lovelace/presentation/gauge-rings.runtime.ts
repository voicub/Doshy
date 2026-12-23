import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  arcPath,
  dashOffset,
  fractionOf,
  ringRadii,
} from '@/features/lovelace/domain/lovelace-gauge-arc.utils';
import type { GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import {
  gaugeReading,
  type GaugeConfig,
  type RingRow,
} from '@/features/lovelace/domain/lovelace-gauge-model.utils';
import {
  countDecimals,
  displayNumber,
  gaugeRange,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { svgAt, widthOf } from '@/features/lovelace/presentation/gauge-svg.runtime';

// Activity rings: one to four concentric rings from several entities, each with its own colour, and their icons and values in the centre.

const CX = 100;
const OUTER = 88;
const THICKNESS = [0, 16, 14, 10, 9];
const TRACK = 'rgb(var(--ml-text-rgb) / .12)';
const PALETTE = ['var(--dc-accent)', 'var(--dc-accent2)', '#ffb020', '#3ddc84'];
const VALUE_SIZE = [0, 34, 22, 16, 13];

type RingView = {
  row: RingRow;
  color: string;
  fraction: number;
  value: number | null;
  unit: string;
  gone: boolean;
  text?: string;
  name: string;
  decimals?: number;
};

function viewOf(ctx: CardContext, c: GaugeConfig, row: RingRow, i: number): RingView {
  const reading = gaugeReading(
    ctx,
    { ...c, value: undefined, attribute: undefined, value_map: undefined, unit: row.unit },
    row.entity,
  );
  const { min, max } = gaugeRange(row.min, row.max, ctx.st(row.entity));
  return {
    row,
    color: row.color ?? PALETTE[i % PALETTE.length],
    fraction: reading.value === null ? 0 : fractionOf(reading.value, min, max),
    value: reading.value,
    unit: reading.unit,
    gone: reading.gone,
    text: reading.text,
    name: row.name ?? ctx.name(row.entity),
    decimals: row.decimals,
  };
}

const valueOf = (m: GaugeModel, v: RingView): string => {
  if (v.value === null) return esc(v.gone ? '--' : (v.text ?? '--'));
  const dec = countDecimals(v.value, v.decimals ?? m.decimals);
  const shown = esc(displayNumber(v.value, dec, m.locale));
  return m.countUp
    ? `<span data-count="${v.value}" data-dec="${dec}" data-keep>${shown}</span>`
    : shown;
};

export function ringsGauge(
  ctx: CardContext,
  m: GaugeModel,
  c: GaugeConfig,
  rows: readonly RingRow[],
): string {
  if (!rows.length) return `<div class="dc-empty">Add one to four entities under rings.</div>`;
  const n = rows.length;
  const thick = m.thickness ?? widthOf(ctx, 'ring', THICKNESS[Math.min(n, 4)]);
  const radii = ringRadii(n, OUTER, thick, n >= 3 ? 3.5 : 5);
  const views = rows.map((r, i) => viewOf(ctx, c, r, i));
  const cap = m.rounded ? 'round' : 'butt';
  const svg = radii
    .map((r, i) => {
      const v = views[i];
      const f = m.animated && v.value !== null ? 0 : v.fraction;
      const d = arcPath(CX, CX, r, 0, 360);
      const empty = f <= 0 || v.value === null;
      const tip = `${esc(v.name)}\n${v.value === null ? '--' : esc(`${displayNumber(v.value, countDecimals(v.value, v.decimals ?? m.decimals), m.locale)}${v.unit ? ` ${v.unit}` : ''}`)}`;
      return (
        `<path ${svgAt(ctx, 'track', 'g-track', TRACK)} d="${d}" fill="none" stroke-width="${thick}"/>` +
        `<path ${svgAt(ctx, 'ring', `g-arc g-anim${empty ? ' g-empty' : ''}`, v.color, '', v.row.entity)} ${ctx.act('ring', v.row.entity)} d="${d}" fill="none" stroke-width="${thick}" stroke-linecap="${cap}" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${dashOffset(f)}" data-tip="${tip}" data-tip-color="${esc(v.color)}"/>`
      );
    })
    .join('');
  const size = VALUE_SIZE[Math.min(n, 4)];
  const centre = views
    .map(
      (v) =>
        `<div class="rg-row" style="--rc:${esc(v.color)};font-size:max(${size}px,calc(var(--k,1)*12px))">${ctx.icon('icon', v.row.entity, v.row.icon)}<span ${ctx.at('value', 'rg-val dc-value', v.row.entity)}>${valueOf(m, v)}${m.showValue && v.unit && v.value !== null ? `<small>${esc(v.unit)}</small>` : ''}</span></div>`,
    )
    .join('');
  const legend = views
    .map(
      (v) =>
        `<span class="rg-key" style="--rc:${esc(v.color)}" ${ctx.act('ring', v.row.entity)}><i></i><span ${ctx.at('label', 'dc-ellipsis', v.row.entity)}>${esc(v.name)}</span></span>`,
    )
    .join('');
  return (
    `<div class="rg"><svg class="g-svg rg-svg" viewBox="-6 -6 212 212" role="img">${svg}<foreignObject x="34" y="34" width="132" height="132"><div class="rg-centre">${centre}</div></foreignObject></svg>` +
    `${ctx.visible('label') ? `<div class="rg-legend">${legend}</div>` : ''}</div>`
  );
}
