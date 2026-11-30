import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  curveLayout,
  dayLabel,
  hourLabel,
  type ForecastEntry,
  type ForecastType,
} from '@/features/lovelace/domain/lovelace-media-forecast.utils';
import { isNight, sceneOf } from '@/features/lovelace/domain/lovelace-media-weather.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { weatherIcon } from '@/features/lovelace/presentation/weather-scene.utils';

// The forecast curve and the hourly strip of doshy-weather: a row of labels and icons, a smooth temperature plot (SVG) and the precipitation text, all on the same columns.

export type CurveKind = 'day' | 'hour';
export type CurveInput = {
  entries: readonly ForecastEntry[];
  kind: CurveKind;
  /** the daily forecast type, for the night entries of a twice daily one */ type: ForecastType;
  width: number;
  now: number;
  locale?: string;
  hour12?: boolean;
  unit: string;
  precipUnit: string;
  precipitation: boolean;
};

const HIGH = '#ffa45c';
const LOW = '#62b6ff';
const RAIN = '#3d93e6';
const SHAPE: Record<CurveKind, { height: number; minCol: number; bar: number; id: string }> = {
  day: { height: 120, minCol: 44, bar: 18, id: 'day' },
  hour: { height: 84, minCol: 52, bar: 14, id: 'hour' },
};

const temp = (v: number | null): string => (v === null ? '' : `${Math.round(v)}°`);

function precipText(e: ForecastEntry, unit: string, locale?: string): string {
  if (e.pop !== null && e.pop > 0) return `${Math.round(e.pop)}%`;
  return e.precip !== null && e.precip > 0
    ? `${formatNumber(e.precip, 1, locale)} ${unit}`.trim()
    : '';
}

function tip(e: ForecastEntry, title: string, label: string, p: string, unit: string): string {
  const range = e.low !== null ? `${temp(e.high)} / ${temp(e.low)}` : temp(e.high);
  return [title, `${range} ${unit.replace('°', '')}`.trim(), label, p ? `Precipitation ${p}` : '']
    .filter(Boolean)
    .join('\n');
}

/** The curve markup, or a one line note when there is nothing to draw. */
export function curveHtml(ctx: CardContext, i: CurveInput): string {
  const sh = SHAPE[i.kind];
  if (!i.entries.length) return '<div class="wx-empty">Forecast not available.</div>';
  const barMax = i.precipitation ? sh.bar : 0;
  const L = curveLayout(i.entries, {
    width: i.width,
    height: sh.height,
    padTop: 22,
    padBottom: i.kind === 'day' ? 26 : 10,
    barMax,
    minCol: sh.minCol,
  });
  const scroll = L.width > i.width + 0.5;
  const w = scroll ? `${Math.round(L.width)}px` : '100%';
  const cols = `grid-template-columns:repeat(${i.entries.length},${scroll ? `${L.colWidth}px` : '1fr'})`;
  const frost =
    /c/i.test(i.unit) && L.zeroY !== null
      ? `<line class="wx-frost" x1="0" x2="${L.width}" y1="${L.zeroY}" y2="${L.zeroY}"/>`
      : '';
  const hi = ctx.style('curve_high');
  const dotColor = colorValue(hi.color) || (L.ranged ? HIGH : 'var(--dc-accent)');
  const lowColor = colorValue(ctx.style('curve_low').color) || LOW;
  const gid = `wxa-${sh.id}`;
  const area = L.area
    ? `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dotColor}" stop-opacity=".38"/><stop offset="1" stop-color="${dotColor}" stop-opacity="0"/></linearGradient></defs><path d="${L.area}" fill="url(#${gid})"/>`
    : '';
  const band = L.band
    ? `<path d="${L.band}" style="fill:var(--dc-c);fill-opacity:.16;${esc(styleToSvg(ctx.style('curve_band'), { stroke: HIGH }))}"/>`
    : '';
  const lines = `${L.low ? `<path class="wx-line" d="${L.low}" style="${esc(styleToSvg(ctx.style('curve_low'), { stroke: LOW }))}"/>` : ''}<path class="${cx('wx-line', 'draw', ctx.anim('curve_high'))}" pathLength="1" d="${L.high}" style="${esc(styleToSvg(hi, { stroke: L.ranged ? HIGH : 'var(--dc-accent)' }))}"/>`;
  const dayTemp = ctx.style('day_temp');
  const hourTemp = ctx.style('hour_temp');
  const tStyle = esc(styleToSvg(i.kind === 'day' ? dayTemp : hourTemp));
  const dots = L.cols
    .map(
      (c) =>
        `<circle class="wx-dot" cx="${c.x}" cy="${c.yHigh}" r="3.6" style="--dc-c:${dotColor}"/>${c.yLow !== null ? `<circle class="wx-dot" cx="${c.x}" cy="${c.yLow}" r="3" style="--dc-c:${lowColor}"/>` : ''}`,
    )
    .join('');
  const shown = (kind: CurveKind) =>
    kind === 'day' ? ctx.visible('day_temp') : ctx.visible('hour_temp');
  const texts = shown(i.kind)
    ? L.cols
        .map(
          (c) =>
            `<text class="wx-t" x="${c.x}" y="${c.yHigh - 10}" style="${tStyle}">${temp(c.entry.high)}</text>${c.yLow !== null ? `<text class="wx-t lo" x="${c.x}" y="${c.yLow + 19}" style="${tStyle}">${temp(c.entry.low)}</text>` : ''}`,
        )
        .join('')
    : '';
  const bars = barMax
    ? `<g style="${esc(`fill-opacity:.7;${styleToSvg(ctx.style('precip'), { stroke: RAIN })}`)}">${L.cols.map((c) => (c.barH > 0 ? `<rect class="wx-bar" x="${c.x - 4}" y="${sh.height - 3 - c.barH}" width="8" height="${c.barH}" rx="3"/>` : '')).join('')}</g>`
    : '';
  const labelId = i.kind === 'day' ? 'day_label' : 'hour_label';
  const iconId = i.kind === 'day' ? 'day_icon' : 'hour_icon';
  const head = L.cols
    .map((c, n) => {
      const e = c.entry;
      const night = i.kind === 'hour' ? isNight(undefined, e.t) : e.daytime === false;
      const scene = sceneOf(e.condition, night);
      const first = n === 0 && i.kind === 'hour';
      const title = first
        ? 'Now'
        : i.kind === 'day'
          ? dayLabel(e, i.now, i.locale)
          : hourLabel(e.t, i.locale, i.hour12);
      const p = precipText(e, i.precipUnit, i.locale);
      const iconCss = ctx.css(iconId);
      return `<div class="${cx('wx-cell', first && 'now')}" data-tip="${esc(tip(e, title, scene.label, p, i.unit))}">${ctx.visible(labelId) ? `<span ${ctx.at(labelId, 'wx-dl')}>${esc(title)}</span>` : ''}${ctx.visible(iconId) ? `<span style="display:contents;${esc(iconCss)}">${weatherIcon(scene)}</span>` : ''}</div>`;
    })
    .join('');
  const prec = i.precipitation
    ? `<div class="wx-grid" style="${cols}">${L.cols.map((c) => `<div class="wx-cell"><span ${ctx.at('precip', 'wx-pr')}>${esc(precipText(c.entry, i.precipUnit, i.locale))}</span></div>`).join('')}</div>`
    : '';
  const plot = `<svg class="wx-plot" width="${scroll ? Math.round(L.width) : '100%'}" height="${sh.height}" viewBox="0 0 ${L.width} ${sh.height}" preserveAspectRatio="none" role="img" aria-label="${i.kind === 'day' ? 'Daily' : 'Hourly'} temperature forecast">${frost}${area}${band}${bars}${lines}${dots}${texts}</svg>`;
  return `<div class="wx-scroll"><div style="width:${w}"><div class="wx-grid" style="${cols}">${head}</div>${plot}${prec}</div></div>`;
}
