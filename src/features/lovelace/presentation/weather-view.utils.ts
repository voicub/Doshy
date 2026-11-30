import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { formatNumber, withUnit } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type {
  ForecastEntry,
  ForecastType,
} from '@/features/lovelace/domain/lovelace-media-forecast.utils';
import {
  compassText,
  degreesText,
  uvLevel,
  type Conditions,
  type Scene,
} from '@/features/lovelace/domain/lovelace-media-weather.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { glyph } from '@/features/lovelace/presentation/media-icons.utils';
import { curveHtml } from '@/features/lovelace/presentation/weather-curve.utils';
import { compassHtml, orbHtml } from '@/features/lovelace/presentation/weather-scene.utils';

// The markup of doshy-weather: pure functions from a model (readings, scene, forecast entries) and the card context to HTML. The card owns the subscriptions.

export type WeatherModel = {
  id: string;
  layout: 'orb' | 'compact' | 'forecast' | 'full';
  wide: boolean;
  /** the card width in px */ width: number;
  scene: Scene;
  c: Conditions;
  tempUnit: string;
  precipUnit: string;
  locale?: string;
  hour12?: boolean;
  now: number;
  days: ForecastEntry[];
  hours: ForecastEntry[];
  dayType: ForecastType;
  loading: boolean;
};

type Cfg = Record<string, unknown>;
const on = (cfg: Cfg, key: string): boolean => cfg[key] !== false;
const GAP = 12;

const chip = (
  ctx: CardContext,
  id: 'chips' | 'uv',
  icon: string,
  text: string,
  extra = '',
): string =>
  ctx.visible(id) ? `<span ${ctx.at(id, 'wx-chip', undefined, extra)}>${icon}${text}</span>` : '';

function chipsHtml(ctx: CardContext, cfg: Cfg, m: WeatherModel): string {
  const c = m.c;
  const out: string[] = [];
  if (on(cfg, 'show_humidity') && c.humidity !== null)
    out.push(chip(ctx, 'chips', glyph('drop'), `${formatNumber(c.humidity, 0, m.locale)}%`));
  const compass = m.layout === 'full' && on(cfg, 'show_compass');
  if (on(cfg, 'show_wind') && c.wind && !compass)
    out.push(
      chip(
        ctx,
        'chips',
        glyph('wind'),
        `${withUnit(c.wind.value, c.wind.unit, 0, m.locale)}${c.bearing !== null ? ` <small>${compassText(c.bearing)}</small>` : ''}`,
      ),
    );
  if (on(cfg, 'show_pressure') && c.pressure)
    out.push(
      chip(
        ctx,
        'chips',
        glyph('gauge'),
        withUnit(c.pressure.value, c.pressure.unit, c.pressure.value < 100 ? 2 : 0, m.locale),
      ),
    );
  if (on(cfg, 'show_uv') && c.uv !== null) {
    const u = uvLevel(c.uv);
    out.push(
      chip(
        ctx,
        'uv',
        '<i class="dot"></i>',
        `UV ${formatNumber(c.uv, 1, m.locale)} <small>${u.label}</small>`,
        `--uvc:${u.color}`,
      ),
    );
  }
  return out.length ? `<div class="wx-chips">${out.join('')}</div>` : '';
}

function nowHtml(
  ctx: CardContext,
  cfg: Cfg,
  m: WeatherModel,
  withChips: boolean,
  left = false,
): string {
  const t = m.c.temperature;
  const value = t ? Math.round(t.value) : null;
  const unit = t ? t.unit : m.tempUnit;
  const temp = ctx.visible('temp')
    ? `<div ${ctx.at('temp', 'wx-temp')}>${value === null ? '-' : `<span data-count="${value}" data-dec="0">${value}</span>`}<span class="wx-unit">${esc(unit)}</span></div>`
    : '';
  const cond = ctx.visible('condition')
    ? `<div ${ctx.at('condition', 'wx-cond')}>${ctx.text('condition', m.scene.label)}</div>`
    : '';
  const feels =
    on(cfg, 'show_feels_like') && m.c.feels && ctx.visible('feels')
      ? `<div ${ctx.at('feels', 'wx-feels')}>${ctx.text('feels', `Feels like ${degreesText(m.c.feels)}`)}</div>`
      : '';
  return `<div class="${cx('wx-now', left && 'left')}">${temp}${cond}${feels}${withChips ? chipsHtml(ctx, cfg, m) : ''}</div>`;
}

function orbBlock(ctx: CardContext, m: WeatherModel, size: '' | 'mid' | 'small'): string {
  if (!ctx.visible('orb')) return '';
  return `<div ${ctx.at('orb', 'wx-orbwrap')} ${ctx.act('orb', m.id)} aria-label="${esc(m.scene.label)}">${orbHtml(m.scene, size)}</div>`;
}

function compassBlock(ctx: CardContext, cfg: Cfg, m: WeatherModel): string {
  const w = m.c.wind;
  if (!on(cfg, 'show_compass') || !w || !ctx.visible('compass')) return '';
  const speed = withUnit(w.value, w.unit, 0, m.locale);
  const arrow = ctx.style('compass').color
    ? `--wx-arrow:${colorValue(ctx.style('compass').color)}`
    : '';
  const from = m.c.bearing !== null ? `from ${compassText(m.c.bearing)}` : '';
  const gust = m.c.gust ? `gusts ${withUnit(m.c.gust.value, m.c.gust.unit, 0, m.locale)}` : '';
  return `<div ${ctx.at('compass', 'wx-wind', undefined, arrow)}>${compassHtml(m.c.bearing, speed)}<div class="wx-wind-txt"><b>${esc(speed)}</b><small>${esc([from, gust].filter(Boolean).join(', '))}</small></div></div>`;
}

const section = (title: string, body: string): string =>
  `<div class="wx-fc"><div class="wx-sec">${title}</div>${body}</div>`;

function forecastBlocks(ctx: CardContext, cfg: Cfg, m: WeatherModel, hourly: boolean): string {
  const width = Math.max(80, m.width - GAP * 2 - 2);
  const base = {
    type: m.dayType,
    width,
    now: m.now,
    locale: m.locale,
    hour12: m.hour12,
    unit: m.tempUnit,
    precipUnit: m.precipUnit,
    precipitation: on(cfg, 'show_precipitation'),
  };
  const parts: string[] = [];
  if (hourly && on(cfg, 'show_hourly') && (m.hours.length || m.loading))
    parts.push(
      section(
        'Next hours',
        m.hours.length
          ? curveHtml(ctx, {
              ...base,
              entries: m.hours,
              kind: 'hour',
              precipitation: base.precipitation,
            })
          : '<div class="wx-empty">Loading forecast...</div>',
      ),
    );
  if (on(cfg, 'show_forecast'))
    parts.push(
      section(
        m.dayType === 'twice_daily'
          ? 'Day and night'
          : `${m.days.length || ''} day forecast`.trim(),
        m.days.length || !m.loading
          ? curveHtml(ctx, { ...base, entries: m.days, kind: 'day' })
          : '<div class="wx-empty">Loading forecast...</div>',
      ),
    );
  return parts.join('');
}

export function weatherHtml(ctx: CardContext, cfg: Cfg, m: WeatherModel): string {
  const wide = m.wide;
  const place =
    on(cfg, 'show_location') && ctx.visible('location')
      ? `<div class="wx-head"><span ${ctx.at('location', 'dc-grow dc-ellipsis')}>${ctx.text('location', ctx.name(m.id), m.id)}</span></div>`
      : '';
  const cls = cx('wx', m.layout, wide && 'wide');
  if (m.layout === 'compact') {
    const hl = m.days[0];
    const range =
      hl && hl.low !== null
        ? `<div class="wx-feels">H ${Math.round(hl.high ?? 0)}° L ${Math.round(hl.low)}°</div>`
        : '';
    return `<div class="${cls}"><div class="wx-top row">${orbBlock(ctx, m, 'mid')}${nowHtml(ctx, cfg, m, false, true)}${range}</div>${chipsHtml(ctx, cfg, m)}</div>`;
  }
  if (m.layout === 'forecast') {
    const head = `<div class="wx-top row">${orbBlock(ctx, m, 'small')}${nowHtml(ctx, cfg, m, false, true)}${place ? `<div class="wx-place">${place}</div>` : ''}</div>`;
    return `<div class="${cls}">${head}${forecastBlocks(ctx, cfg, m, true)}</div>`;
  }
  if (m.layout === 'orb')
    return `<div class="${cls}">${place}<div class="wx-top">${orbBlock(ctx, m, '')}${nowHtml(ctx, cfg, m, true)}</div></div>`;
  const side = wide ? compassBlock(ctx, cfg, m) : '';
  const below = wide ? '' : compassBlock(ctx, cfg, m);
  return `<div class="${cls}">${place}<div class="wx-top">${orbBlock(ctx, m, '')}${nowHtml(ctx, cfg, m, true)}${side}</div>${below ? `<div class="wx-chips">${below}</div>` : ''}${forecastBlocks(ctx, cfg, m, true)}</div>`;
}
