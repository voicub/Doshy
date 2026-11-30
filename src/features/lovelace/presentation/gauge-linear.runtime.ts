import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { compactNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import type { GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import {
  countDecimals,
  displayNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { zoneFractions } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';

// The linear gauge: a horizontal or vertical bar (real HTML, so the sizes are real pixels) with zones, ticks, markers, the value and a second line.

const DEFAULT_THICKNESS = 16;

const valueHtml = (ctx: CardContext, m: GaugeModel): string => {
  if (!m.showValue || !ctx.visible('value')) return '';
  const unit =
    ctx.visible('unit') && m.unit && m.value !== null && m.text === undefined
      ? `<span ${ctx.at('unit', 'lin-unit')}>${esc(ctx.render(ctx.style('unit').text ?? m.unit))}</span>`
      : '';
  let num: string;
  if (m.valueOverride !== undefined) num = m.valueOverride;
  else if (m.value === null || m.text !== undefined) num = esc(m.gone ? '--' : (m.text ?? '--'));
  else {
    const dec = countDecimals(m.value, m.decimals);
    const shown = esc(displayNumber(m.value, dec, m.locale));
    num = m.countUp
      ? `<span data-count="${m.value}" data-dec="${dec}" data-keep>${shown}</span>`
      : shown;
  }
  return `<div ${ctx.at('value', 'lin-val dc-value')}>${num}${unit}</div>`;
};

/** The pieces of the bar: zone strips (segments mode), the fill, markers. `along` is the CSS property that runs along the bar. */
export function linearGauge(ctx: CardContext, m: GaugeModel): string {
  const thick = Math.max(2, ctx.style('arc').width ?? m.thickness ?? DEFAULT_THICKNESS);
  const f = m.animated && m.value !== null ? 0 : m.fraction;
  const pct = +(f * 100).toFixed(2);
  const dir = m.vertical ? 'v' : 'h';
  const round = m.rounded ? thick : 0;
  const color = colorValue(ctx.style('arc').color) || m.color;
  const gradient =
    m.mode === 'gradient' && m.stops.length
      ? m.stops.map((s) => `${esc(s.color)} ${+(s.offset * 100).toFixed(1)}%`).join(',')
      : '';
  const bg = gradient ? `linear-gradient(${m.vertical ? '0deg' : '90deg'},${gradient})` : color;
  const clip = m.vertical
    ? `inset(${100 - pct}% 0 0 0 round ${round}px)`
    : `inset(0 ${100 - pct}% 0 0 round ${round}px)`;
  const segments = m.mode === 'segments' && m.zones.length;
  const strips = segments
    ? zoneFractions(m.zones, m.min, m.max)
        .map(
          (z) =>
            `<i class="lin-seg" style="--a:${+(z.f0 * 100).toFixed(2)}%;--b:${+(z.f1 * 100).toFixed(2)}%;background:${esc(z.color)};opacity:${m.value !== null && z.f0 < f ? 1 : 0.32}"></i>`,
        )
        .join('')
    : '';
  const band =
    !segments && m.zones.length && ctx.visible('zone')
      ? `<div ${ctx.at('zone', 'lin-band')}>${zoneFractions(m.zones, m.min, m.max)
          .map(
            (z) =>
              `<i style="--a:${+(z.f0 * 100).toFixed(2)}%;--b:${+(z.f1 * 100).toFixed(2)}%;background:${esc(z.color)}"></i>`,
          )
          .join('')}</div>`
      : '';
  const fill = segments
    ? ''
    : `<div ${ctx.at('arc', `lin-fill${m.value === null ? ' lin-empty' : ''}`, undefined, `--lc:${color};background:${bg};clip-path:${clip};-webkit-clip-path:${clip}`)}></div>`;
  const pip =
    segments && m.value !== null
      ? `<i ${ctx.at('needle', 'lin-pip')} style="--f:${pct / 100}"></i>`
      : '';
  const marks = m.marks
    .filter((mk) => mk.value >= m.min && mk.value <= m.max)
    .map((mk) => {
      const id = mk.kind === 'target' ? 'target' : 'marker';
      const tip = `${mk.label ?? (mk.kind === 'target' ? 'Target' : 'Marker')}\n${mk.value}${m.unit ? ` ${m.unit}` : ''}`;
      const pos = (mk.value - m.min) / (m.max - m.min);
      return `<i ${ctx.at(id, `lin-mark ${mk.kind}`, undefined, `--f:${pos};${mk.color ? `background:${esc(mk.color)}` : ''}`)} data-tip="${esc(tip)}"></i>`;
    })
    .join('');
  const ticks =
    m.showTicks && m.ticks.length && ctx.visible('ticks')
      ? `<div class="lin-ticks">${m.ticks.map((t) => `<i ${ctx.at('ticks', `tk${t.major ? ' maj' : ''}`, undefined, `--f:${t.fraction}`)}>${t.major && m.showTickLabels && ctx.visible('tick_labels') ? `<b ${ctx.at('tick_labels')}>${esc(compactNumber(t.value))}</b>` : ''}</i>`).join('')}</div>`
      : '';
  const limits =
    m.showLimits && ctx.visible('limits')
      ? `<div ${ctx.at('limits', 'lin-limits')}><span>${esc(compactNumber(m.min))}</span><span>${esc(compactNumber(m.max))}</span></div>`
      : '';
  const sec =
    m.secondary && ctx.visible('secondary')
      ? `<div ${ctx.at('secondary', 'lin-sec')}>${m.secondary}</div>`
      : '';
  const bar = `<div class="lin-barwrap"><div ${ctx.at('track', 'lin-track', undefined, `--th:${thick}px;border-radius:${round}px`)}>${strips}${band}${fill}${pip}${marks}</div>${ticks}${limits}</div>`;
  return `<div class="lin ${dir}" style="--th:${thick}px">${m.vertical ? `${bar}<div class="lin-side">${valueHtml(ctx, m)}${sec}</div>` : `<div class="lin-side">${valueHtml(ctx, m)}${sec}</div>${bar}`}</div>`;
}
