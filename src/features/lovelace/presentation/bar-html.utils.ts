import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type {
  BarModeName,
  BarRow,
} from '@/features/lovelace/domain/lovelace-shape-bar-model.utils';
import { percentText, valueText } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { colorValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import { tipOf } from '@/features/lovelace/presentation/shape-common.runtime';

// The markup of one bar: row, rank, icon, name, track with bands and grid ticks, the bar (or its stacked segments), target marker and value. Strings only; the card patches them in.

export type BarDraw = {
  ctx: CardContext;
  mode: BarModeName;
  vertical: boolean;
  /** horizontal bars: names above the bar, or in a column to its left */ nameAbove: boolean;
  valuePosition: 'end' | 'inside' | 'none';
  showIcon: boolean;
  showName: boolean;
  showRank: boolean;
  thickness: number;
  rounded: boolean;
  grid: boolean;
  ticks: readonly { value: number; at: number }[];
  decimals?: number;
  locale?: string;
  /** colours of stacked segments that have none of their own */ palette: readonly string[];
  /** px a horizontal track is about wide: a value that does not fit inside its bar moves to the bar's end */ trackPx: number;
};

const MIN_INSIDE = 18;
const INSIDE_CHAR_PX = 7.2;
const INSIDE_PAD_PX = 18;
const BAND_TINT = ['.07', '.12', '.18'];

/** Style of a part that fills with a colour (the bar): the element's CSS without a text colour, so a value inside the bar stays readable. */
function fillCss(
  ctx: CardContext,
  element: string,
  entity: string | undefined,
  extra: string,
): string {
  const s = ctx.style(element, entity);
  const grad = s.gradient !== false;
  const to = s.gradient_to ? colorValue(s.gradient_to) : '';
  const fill = to
    ? `linear-gradient(var(--br-dir), var(--c), ${to})`
    : grad
      ? `linear-gradient(var(--br-dir), color-mix(in srgb, var(--c) 58%, var(--ml-bg1)), var(--c))`
      : 'var(--c)';
  const own = colorValue(s.color);
  const opacity = typeof s.fill === 'number' ? `opacity:${Math.min(1, Math.max(0, s.fill))};` : '';
  return `${own ? `--c:${own};` : ''}background:${fill};${opacity}${styleToCss({ ...s, color: undefined, background: undefined, opacity: undefined, fill: undefined, visible: undefined })};${extra}`;
}

function valueRaw(m: BarRow, d: BarDraw): string {
  if (m.row.value === null) return 'n/a';
  return d.mode === 'progress' && m.row.unit === '%'
    ? valueText(m.row.value, '%', d.decimals, d.locale)
    : valueText(m.row.value, m.row.unit, d.decimals, d.locale);
}

/** Where a value placed inside its bar goes: inside when the bar is wide enough for the text, else after the bar's end (the longer side of the track). */
function insidePlace(m: BarRow, d: BarDraw): 'inside' | 'after' {
  if (d.vertical || m.segments.length > 1) return 'inside';
  const need = valueRaw(m, d).length * INSIDE_CHAR_PX + INSIDE_PAD_PX;
  return m.frac * d.trackPx >= need || m.frac >= 0.5 ? 'inside' : 'after';
}

function valueSpan(
  ctx: CardContext,
  m: BarRow,
  d: BarDraw,
  place: 'inside' | 'after' | 'end',
): string {
  const e = m.row.entity;
  if (!ctx.visible('value', e)) return '';
  return `<span ${ctx.at('value', cx('br-val dc-value', place === 'inside' && 'inside', place === 'after' && 'after'), e)}>${ctx.text('value', valueRaw(m, d), e)}</span>`;
}

function barFill(ctx: CardContext, m: BarRow, d: BarDraw, valueInside: string): string {
  const e = m.row.entity;
  if (!ctx.visible('bar', e)) return '';
  const bulletCls = d.mode === 'bullet' ? 'bullet' : '';
  if (m.segments.length) {
    const segs = m.segments
      .map((s, i) => {
        const st = ctx.style('segment', e);
        if (st.visible === false) return '';
        const c =
          colorValue(st.color) ||
          (s.color ? colorValue(s.color) : d.palette[i % Math.max(1, d.palette.length)]);
        return `<span class="br-seg" data-key="${esc(s.key)}" style="flex:${Math.max(0.0001, s.value)} 1 0;background:${esc(c)}" data-tip="${tipOf(s.name, valueText(s.value, m.row.unit, d.decimals, d.locale), percentText(m.frac > 0 ? (s.to - s.from) / m.frac : 0, d.locale))}"></span>`;
      })
      .join('');
    return `<div class="${cx('br-bar stack', ctx.anim('bar', e))}" style="${esc(fillCss(ctx, 'bar', e, 'background:none'))}">${segs}${valueInside}</div>`;
  }
  return `<div class="${cx('br-bar', bulletCls, ctx.anim('bar', e))}" style="${esc(fillCss(ctx, 'bar', e, ''))}">${valueInside}</div>`;
}

function trackInner(ctx: CardContext, m: BarRow, d: BarDraw, valueInside: string): string {
  const e = m.row.entity;
  const bands = m.bands
    .map((b, i) => {
      const st = ctx.style('band', e);
      if (st.visible === false) return '';
      const c =
        colorValue(st.color) ||
        (b.color
          ? colorValue(b.color)
          : `rgb(var(--ml-text-rgb) / ${BAND_TINT[Math.min(i, BAND_TINT.length - 1)]})`);
      const pos = d.vertical
        ? `bottom:${b.from * 100}%;height:${(b.to - b.from) * 100}%`
        : `left:${b.from * 100}%;width:${(b.to - b.from) * 100}%`;
      return `<span class="br-band" data-key="b${i}" style="${pos};background:${esc(c)}"></span>`;
    })
    .join('');
  const ticks =
    d.grid && ctx.visible('grid')
      ? d.ticks
          .map(
            (t) =>
              `<span ${ctx.at('grid', 'br-tick', undefined, d.vertical ? `bottom:${t.at * 100}%` : `left:${t.at * 100}%`)} data-key="t${t.value}"></span>`,
          )
          .join('')
      : '';
  const target =
    m.target !== undefined && ctx.visible('target', e)
      ? `<span ${ctx.at('target', 'br-target', e, d.vertical ? `bottom:${m.target * 100}%` : `left:${m.target * 100}%`)} data-tip="${tipOf('Target', valueText(m.targetValue ?? null, m.row.unit, d.decimals, d.locale))}"></span>`
      : '';
  return `${bands}${ticks}${barFill(ctx, m, d, valueInside)}${target}`;
}

export function barRowHtml(m: BarRow, d: BarDraw): string {
  const { ctx } = d;
  const e = m.row.entity;
  if (!ctx.visible('row', e)) return '';
  const colour = colorValue(m.row.color) || 'var(--ml-accent)';
  const thick =
    d.valuePosition === 'inside' && !d.vertical ? Math.max(d.thickness, MIN_INSIDE) : d.thickness;
  const gone = m.row.value === null;
  const tip = tipOf(
    m.row.name,
    gone ? 'No value right now' : valueText(m.row.value, m.row.unit, d.decimals, d.locale),
    d.mode === 'progress' || m.target !== undefined ? percentText(m.frac, d.locale) : undefined,
    m.target !== undefined
      ? `Target ${valueText(m.targetValue ?? null, m.row.unit, d.decimals, d.locale)}`
      : undefined,
  );
  const rank =
    d.showRank && ctx.visible('rank', e)
      ? `<span ${ctx.at('rank', cx('br-rank', m.rank <= 3 && 'top'), e)}>${m.rank}</span>`
      : '';
  const icon =
    d.showIcon && ctx.visible('icon', e)
      ? `<span class="br-icbox">${ctx.icon('icon', e, m.row.icon)}</span>`
      : '';
  const name =
    d.showName && ctx.visible('name', e)
      ? `<span ${ctx.at('name', 'br-name dc-ellipsis', e)}>${ctx.text('name', m.row.name, e)}</span>`
      : '';
  const place = d.valuePosition === 'inside' ? insidePlace(m, d) : 'end';
  const inside =
    d.valuePosition === 'inside' && place === 'inside' ? valueSpan(ctx, m, d, 'inside') : '';
  const after =
    d.valuePosition === 'inside' && place === 'after' ? valueSpan(ctx, m, d, 'after') : '';
  const end = d.valuePosition === 'end' ? valueSpan(ctx, m, d, 'end') : '';
  const track = ctx.visible('track', e)
    ? `<div ${ctx.at('track', 'br-track', e)}>${trackInner(ctx, m, d, inside)}${after}</div>`
    : '';
  const act = e ? ctx.act('row', e) : 'role="button" tabindex="0"';
  const common = `data-key="${esc(m.row.key)}" ${act} aria-label="${esc(`${m.row.name}: ${gone ? 'no value' : valueText(m.row.value, m.row.unit, d.decimals, d.locale)}`)}" data-tip="${tip}"`;
  const vars = `--c:${esc(colour)};--f:${m.frac};--th:${thick}px;--i:${Math.min(m.rank, 12)};--br-dir:${d.vertical ? 'to top' : 'to right'}`;
  if (d.vertical)
    return `<div ${common} class="${cx('br-col', gone && 'gone')}" style="${esc(`${vars};${ctx.css('row', e)}`)}">${end}${track}${icon || rank}${name}</div>`;
  if (d.nameAbove)
    return `<div ${common} class="${cx('br-row above', gone && 'gone')}" style="${esc(`${vars};${ctx.css('row', e)}`)}"><div class="br-head">${rank}${icon}${name}<span class="dc-grow"></span>${end}</div>${track}</div>`;
  return `<div ${common} class="${cx('br-row left', gone && 'gone')}" style="${esc(`${vars};${ctx.css('row', e)}`)}">${rank}${icon}${name}${track}${end}</div>`;
}
