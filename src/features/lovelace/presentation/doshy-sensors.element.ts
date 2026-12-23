import { SENSORS_SPEC } from '@/features/lovelace/domain/doshy-sensors.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRows, isGone } from '@/features/lovelace/domain/lovelace-entity.utils';
import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { fitFontSize, gridColumns } from '@/features/lovelace/domain/lovelace-misc-fit.utils';
import {
  sparkPaths,
  thresholdLevel,
  trendOf,
  valueParts,
  type Level,
  type SensorRow,
} from '@/features/lovelace/domain/lovelace-misc-sensors.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { SparkSeries } from '@/features/lovelace/presentation/lovelace-misc-sparks.runtime';

type SensorsConfig = CardConfig & {
  entities?: SensorRow[];
  layout?: 'tiles' | 'list' | 'chips';
  columns?: number;
  min_tile_width?: number;
  show_icon?: boolean;
  show_name?: boolean;
  sparkline?: boolean;
  hours?: number;
  trend?: boolean;
};

const GAP = 10;
const TILE_PAD = 12;
const SPARK_H = 30;
const MIN_TILE_PX = 104;
const STACK_PX = 280;
const GONE_PX = 16;
const LEVEL_COLOR: Record<Level, string> = { ok: '', warn: '#ffb020', alert: '#ff5a5f' };
const TREND_ICON = {
  up: 'mdi:arrow-top-right',
  down: 'mdi:arrow-bottom-right',
  flat: 'mdi:arrow-right',
} as const;

const CSS = `
.s-grid { display: grid; gap: ${GAP}px; grid-template-columns: repeat(var(--s-cols, 2), minmax(0, 1fr)); }
.s-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.s-tile { --s-c: var(--dc-accent); position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: ${TILE_PAD}px; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .12); overflow: hidden; }
.s-tile.lvl { border-color: color-mix(in srgb, var(--s-l) 55%, transparent); background: color-mix(in srgb, var(--s-l) 12%, rgb(var(--ml-text-rgb) / .04)); box-shadow: 0 8px calc(var(--ml-glow, .4) * 26px) -14px var(--s-l); }
.s-tile[data-act] { cursor: pointer; }
.s-tile.gone { opacity: .45; }
.s-top { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.s-top .dc-icon { --dc-size: 18px; color: var(--s-c); }
.s-tile.lvl .s-top .dc-icon, .s-tile.lvl .s-num, .s-chip.lvl .dc-icon { color: color-mix(in srgb, var(--s-l) 72%, var(--ml-text)); }
.s-top .s-name { font-size: .82em; line-height: 1.25; opacity: .78; min-width: 0; white-space: normal; overflow-wrap: break-word; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.s-top .dc-icon { flex: none; }
.s-val { display: flex; align-items: baseline; gap: 4px; min-width: 0; line-height: 1.05; }
.s-num { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 750; letter-spacing: -.02em; white-space: nowrap; }
.s-unit { font-size: .85em; opacity: .65; white-space: nowrap; }
.s-trend { margin-left: auto; align-self: center; opacity: .7; display: flex; }
.s-trend .dc-icon { --dc-size: 18px; color: inherit; }
.s-spark { width: 100%; height: ${SPARK_H}px; margin-top: 2px; }
.s-spark path { vector-effect: non-scaling-stroke; }
.s-line { stroke: var(--dc-c, var(--s-l, var(--s-c))); fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
[data-dc-anim='1'] .s-spark { animation: s-reveal .9s ease-out both; }
@keyframes s-reveal { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
.s-list .s-tile { flex-direction: row; align-items: center; gap: 12px; padding: 8px 12px; }
.s-list .s-top { flex: 1; }
.s-list .s-spark { width: 90px; flex: none; height: 26px; margin: 0; }
.s-list .s-val { flex: none; }
.s-list .s-num { font-size: 1.25em; }
.s-list .s-top { align-items: center; }
.s-list .s-tile.stack { flex-wrap: wrap; row-gap: 4px; }
.s-list .s-tile.stack .s-top { flex: 1 1 100%; }
.s-list .s-tile.stack .s-val { order: 1; flex: 1; }
.s-list .s-tile.stack .s-trend { order: 2; }
.s-list .s-tile.stack .s-spark { order: 3; flex: 1 1 100%; width: 100%; }
.s-chip { flex-direction: row; align-items: center; gap: 8px; padding: 5px 12px 5px 8px; border-radius: 999px; }
.s-chip .s-num { font-size: 1.05em; }
.s-title { font-weight: 650; }
`;

class DoshySensors extends DoshyBase<SensorsConfig> {
  static override spec = SENSORS_SPEC;

  private readonly series = new SparkSeries();

  protected override extraCss(): string {
    return CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...entityRows(this.cfg.entities).map((r) => r.entity)];
  }

  protected override onConfig(): void {
    this.series.reset();
  }

  private rows(): SensorRow[] {
    return entityRows<SensorRow>(this.cfg.entities);
  }

  private wantsSpark(row: SensorRow): boolean {
    return (row.sparkline ?? this.cfg.sparkline) !== false && this.cfg.layout !== 'chips';
  }

  private spark(ctx: CardContext, row: SensorRow, w: number, color: string, i: number): string {
    const pts = this.series.get(row.entity);
    const g = sparkPaths(pts, Math.max(40, Math.round(w)), SPARK_H);
    if (!g.line || !ctx.visible('spark', row.entity)) return '';
    const fillColor = colorValue(ctx.style('spark_area', row.entity).color) || color;
    const area = ctx.visible('spark_area', row.entity)
      ? `<path d="${g.area}" fill="url(#sg${i})" stroke="none" style="${esc(styleToSvg(ctx.style('spark_area', row.entity), {}))}"/>`
      : '';
    const line = styleToSvg(ctx.style('spark', row.entity), { stroke: color });
    return `<svg class="s-spark" viewBox="0 0 ${Math.max(40, Math.round(w))} ${SPARK_H}" preserveAspectRatio="none" aria-hidden="true" style="--sa:${fillColor}"><defs><linearGradient id="sg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sa);stop-opacity:.4"/><stop offset="1" style="stop-color:var(--sa);stop-opacity:0"/></linearGradient></defs>${area}<path class="s-line" d="${g.line}" style="${esc(line)}"/></svg>`;
  }

  private tile(ctx: CardContext, row: SensorRow, i: number, tileW: number): string {
    const c = this.cfg;
    const layout = c.layout ?? 'tiles';
    const id = row.entity;
    const st = ctx.st(id);
    const gone = isGone(st);
    const parts = valueParts(st, row, this.hassObj?.locale?.language ?? this.hassObj?.language);
    const level = gone ? 'ok' : thresholdLevel(parts.numeric, row);
    const lvlColor =
      level === 'warn'
        ? colorValue(row.warn_color) || LEVEL_COLOR.warn
        : level === 'alert'
          ? colorValue(row.alert_color) || LEVEL_COLOR.alert
          : '';
    const base = row.color ? colorValue(row.color) : 'var(--dc-accent)';
    const lineColor = lvlColor || base;
    const inner = tileW - 2 * TILE_PAD;
    const fit = fitFontSize(
      parts.value + (parts.unit ? ' ' : ''),
      Math.max(20, inner - parts.unit.length * 9 - (c.trend !== false ? 22 : 0)),
      40,
      { min: 16, max: 36, ratio: 0.6 },
    );
    const size =
      layout === 'tiles' ? (ctx.style('value', id).font_size ?? (gone ? GONE_PX : fit)) : undefined;
    const name = ctx.text('name', row.name || ctx.name(id), id);
    const icon =
      c.show_icon !== false && ctx.visible('icon', id) ? ctx.icon('icon', id, row.icon) : '';
    const top = `<div class="s-top">${icon}${c.show_name !== false && ctx.visible('name', id) && layout !== 'chips' ? `<span ${ctx.at('name', 's-name dc-ellipsis', id)}>${name}</span>` : ''}</div>`;
    const series = this.series.get(id);
    const tr =
      c.trend !== false &&
      layout !== 'chips' &&
      !gone &&
      series.length > 1 &&
      ctx.visible('trend', id)
        ? trendOf(series)
        : null;
    const trend = tr
      ? `<span ${ctx.at('trend', 's-trend', id)} data-tip="Trend over ${Math.round(c.hours ?? 24)} h\n${tr.delta > 0 ? '+' : ''}${formatNumber(tr.delta, 2)}${esc(parts.unit)}"><span class="dc-icon"><ha-icon icon="${TREND_ICON[tr.dir]}"></ha-icon></span></span>`
      : '';
    const unit =
      parts.unit && ctx.visible('unit', id)
        ? `<span ${ctx.at('unit', 's-unit', id)}>${esc(parts.unit)}</span>`
        : '';
    const num = ctx.visible('value', id)
      ? `<span ${ctx.at('value', 's-num', id, size ? `font-size:${size}px` : '')}>${gone ? esc(parts.value) : esc(ctx.style('value', id).text ?? parts.value)}</span>`
      : '';
    const val = `<div class="s-val">${num}${gone ? '' : unit}${layout === 'tiles' ? trend : ''}</div>`;
    const spark =
      layout !== 'chips' && !gone && this.wantsSpark(row)
        ? this.spark(ctx, row, layout === 'list' ? 90 : inner, lineColor, i)
        : '';
    const body =
      layout === 'chips'
        ? `${icon}${val}`
        : layout === 'list'
          ? `${top}${spark}${val}${trend}`
          : `${top}${val}${spark}`;
    const lvl = `${lvlColor ? ' lvl' : ''}${layout === 'list' && tileW < STACK_PX ? ' stack' : ''}`;
    return `<div data-key="s${i}" ${ctx.act('tile', id)} aria-label="${esc(row.name || ctx.name(id))}"${layout === 'chips' ? ` data-tip="${esc(row.name || ctx.name(id))}"` : ''} ${ctx.at('tile', `s-tile${layout === 'chips' ? ' s-chip' : ''}${gone ? ' gone' : ''}${lvl}`, id, `--s-c:${base};${lvlColor ? `--s-l:${lvlColor}` : ''}`)}>${body}</div>`;
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const rows = this.rows();
    if (!rows.length) return '<div class="dc-empty">Add sensors under "entities".</div>';
    const layout = c.layout ?? 'tiles';
    const width = Math.max(0, (view.width || 360) - 24);
    const roomy = Math.max(1, Math.floor((width + GAP) / (MIN_TILE_PX + GAP)));
    const fixed = Math.min(
      roomy,
      layout === 'list' ? Math.max(1, c.columns ?? 1) : (c.columns ?? 0),
    );
    const { cols, tileW } =
      layout === 'list' && !c.columns
        ? { cols: 1, tileW: width }
        : gridColumns(width, GAP, c.min_tile_width ?? 132, fixed);
    const title =
      c.name && ctx.visible('title')
        ? `<div ${ctx.at('title', 's-title dc-ellipsis')}>${ctx.text('title', c.name)}</div>`
        : '';
    const tiles = rows.map((r, i) => this.tile(ctx, r, i, tileW)).join('');
    const wrap =
      layout === 'chips'
        ? `<div class="s-chips">${tiles}</div>`
        : `<div class="s-grid${layout === 'list' ? ' s-list' : ''}" style="--s-cols:${cols}">${tiles}</div>`;
    return `${title}${wrap}`;
  }

  protected override afterPaint(): void {
    const hass = this.hassObj;
    const c = this.cfg;
    if (!hass || c.layout === 'chips') return;
    const ids = this.rows()
      .filter((r) => this.wantsSpark(r) || c.trend !== false)
      .filter(
        (r) =>
          !isGone(hass.states[r.entity]) && Number.isFinite(Number(hass.states[r.entity]?.state)),
      )
      .map((r) => r.entity);
    this.series.ensure(hass, ids, Math.max(1, c.hours ?? 24), () => this.requestPaint());
  }
}

defineCard(DoshySensors);
