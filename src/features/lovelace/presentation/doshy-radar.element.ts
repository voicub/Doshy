import { RADAR_SPEC } from '@/features/lovelace/domain/doshy-radar.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  buildRadar,
  capAxes,
  resolveSeries,
  type RadarScene,
  type RadarSeries,
  type RadarSeriesConfig,
} from '@/features/lovelace/domain/lovelace-shape-radar-model.utils';
import { MIN_AXES } from '@/features/lovelace/domain/lovelace-shape-radar.utils';
import {
  emptyMessage,
  readRows,
  valueText,
} from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { colorValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { RADAR_CSS } from '@/features/lovelace/presentation/radar-styles.constants';
import {
  emptyHtml,
  legendHtml,
  paletteOf,
  SHAPE_CSS,
  svgStyle,
  tipOf,
  titleHtml,
} from '@/features/lovelace/presentation/shape-common.runtime';

type RadarConfig = CardConfig & {
  series?: RadarSeriesConfig[];
  min?: number;
  max?: number;
  scale?: 'common' | 'axis';
  shape?: 'polygon' | 'circle';
  rings?: number;
  fill?: boolean;
  smooth?: boolean;
  markers?: boolean;
  show_axes?: boolean;
  ring_labels?: boolean;
  labels?: 'name' | 'name_value' | 'none';
  start_angle?: number;
  legend?: 'auto' | 'always' | 'none';
  legend_toggle?: boolean;
  max_size?: number;
  decimals?: number;
};

const VB_W = 400;
const VB_H = 360;
const CX = 200;
const CY = 180;
const RADIUS = 122;
const SIDE_WIDTH = 640;
const NUMBERED_PX = 240;
const MIN_RADAR_PX = 100;
const MIN_LABEL_PX = 11.6;
const MAX_LABEL_CHARS = 9;
const LABEL_GAP = 12;
const MIN_RADIUS = 70;
const FALLBACK_WIDTH = 330;

class DoshyRadar extends DoshyBase<RadarConfig> {
  static override spec = RADAR_SPEC;
  private readonly hiddenKeys = new Set<string>();

  constructor() {
    super();
    const toggle = (e: Event) => {
      const leg = (e.target as Element | null)?.closest<HTMLElement>('[data-leg]');
      if (!leg || this.cfg.legend_toggle === false) return;
      const key = leg.dataset.leg ?? '';
      if (this.hiddenKeys.has(key)) this.hiddenKeys.delete(key);
      else this.hiddenKeys.add(key);
      this.requestPaint();
    };
    this.shell.addEventListener('click', toggle);
    this.shell.addEventListener(
      'keydown',
      (e) => (e.key === 'Enter' || e.key === ' ') && toggle(e),
    );
  }

  protected override extraCss(): string {
    return SHAPE_CSS + RADAR_CSS;
  }

  protected override onConfig(): void {
    this.hiddenKeys.clear();
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...(this.cfg.series ?? []).flatMap((s) => s.entities ?? [])];
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    this.tipCss = styleToCss(ctx.style('tooltip'));
    const all = readRows(c, ctx.states);
    const head = titleHtml(ctx);
    const configured = Array.isArray(c.entities)
      ? c.entities.length > 0
      : !!c.entity && !!c.attribute;
    const msg = emptyMessage(all, ctx.states, configured);
    if (msg) return head + emptyHtml(msg);
    const axes = capAxes(all);
    if (axes.length < MIN_AXES)
      return (
        head +
        emptyHtml(
          `A radar needs at least ${MIN_AXES} axes: add ${MIN_AXES - axes.length} more ${MIN_AXES - axes.length === 1 ? 'entity' : 'entities'}.`,
        )
      );
    const series = resolveSeries(axes, c.series, ctx.states);
    const side = (view.width || FALLBACK_WIDTH) >= SIDE_WIDTH;
    const px = Math.round(
      clamp(
        side ? (view.width || FALLBACK_WIDTH) * 0.6 : (view.width || FALLBACK_WIDTH) - 24,
        MIN_RADAR_PX,
        c.max_size ?? 380,
      ),
    );
    const k = VB_W / px;
    const fu = Math.max(ctx.style('axis_label').font_size ?? 12, MIN_LABEL_PX * k);
    // the labels beside the chart need room for MAX_LABEL_CHARS characters: the plot shrinks to leave it
    const radius = clamp(CX - LABEL_GAP - MAX_LABEL_CHARS * 0.6 * fu, MIN_RADIUS, RADIUS);
    const scene = buildRadar(axes, series, {
      min: c.min,
      max: c.max,
      perAxis: c.scale === 'axis',
      start: c.start_angle ?? 0,
      shape: c.shape ?? 'polygon',
      rings: clamp(c.rings ?? 4, 1, 10),
      smooth: c.smooth === true,
      cx: CX,
      cy: CY,
      radius,
      labelGap: LABEL_GAP,
      hidden: this.hiddenKeys,
    });
    const colors = this.colours(series, view);
    const showLegend = c.legend === 'always' || (c.legend !== 'none' && series.length > 1);
    const legend = showLegend
      ? legendHtml(
          ctx,
          series.map((s, i) => ({
            key: s.key,
            name: s.name,
            color: colors[i],
            off: this.hiddenKeys.has(s.key),
          })),
          { toggle: c.legend_toggle !== false, side },
        )
      : '';
    // a chart this narrow cannot carry its axis names at a readable size: the axes are numbered on the chart and named in a list under it
    const numbered = px < NUMBERED_PX && c.labels !== 'none' && ctx.visible('axis_label');
    const svg = this.svg(ctx, scene, series, colors, numbered, k, radius, fu);
    const axisNames = numbered ? this.axisList(scene, series) : '';
    return `${head}<div class="${cx('rd-body', side && 'side')}"><div class="rd-wrap" style="max-width:${px}px;width:100%;--rd-k:${(VB_W / px).toFixed(3)}">${svg}</div>${axisNames}${legend}</div>`;
  }

  private colours(series: readonly RadarSeries[], view: View): string[] {
    const palette = paletteOf(view, series.length);
    return series.map((s, i) => (s.config.color ? colorValue(s.config.color) : palette[i]));
  }

  /** The axes of a numbered radar: "1 Comfort 82" under the chart (the first series' value when the labels carry values). */
  private axisList(scene: RadarScene, series: readonly RadarSeries[]): string {
    const c = this.cfg;
    const locale = this.hass?.locale?.language ?? this.hass?.language;
    const items = scene.axes.map((a, k) => {
      const first = scene.series[0]?.values[k] ?? null;
      const v =
        c.labels === 'name_value' && series.length
          ? ` <span class="v">${esc(valueText(first, a.unit, c.decimals, locale))}</span>`
          : '';
      return `<li><b>${k + 1}</b> ${esc(a.name)}${v}</li>`;
    });
    return `<ol class="rd-axes">${items.join('')}</ol>`;
  }

  private svg(
    ctx: CardContext,
    scene: RadarScene,
    series: readonly RadarSeries[],
    colors: readonly string[],
    numbered: boolean,
    k: number,
    radius: number,
    fu: number,
  ): string {
    const c = this.cfg;
    const locale = this.hass?.locale?.language ?? this.hass?.language;
    const fmt = (v: number | null, unit: string): string => valueText(v, unit, c.decimals, locale);
    const rings = ctx.visible('ring')
      ? scene.rings
          .map(
            (r, i) =>
              `<path class="${cx('rd-ring', i === scene.rings.length - 1 && 'outer')}" d="${r.d}" style="${esc(svgStyle(ctx, 'ring', undefined, 'currentColor'))}"></path>`,
          )
          .join('')
      : '';
    const spokes =
      c.show_axes !== false && ctx.visible('axis')
        ? scene.axes
            .map(
              (a) =>
                `<line class="rd-axis" x1="${CX}" y1="${CY}" x2="${a.end.x.toFixed(1)}" y2="${a.end.y.toFixed(1)}" style="${esc(svgStyle(ctx, 'axis', undefined, 'currentColor'))}"></line>`,
            )
            .join('')
        : '';
    const ringLabels =
      c.ring_labels && ctx.visible('ring_label')
        ? ringsToLabel(scene.rings, k, radius)
            .map(
              (r) =>
                `<text class="rd-ringlabel" x="${CX + 4}" y="${(CY - radius * r.level + Math.max(9, MIN_LABEL_PX * k) + 1).toFixed(1)}" style="${esc(svgStyle(ctx, 'ring_label', undefined, 'currentColor'))};font-size:${Math.max(9, MIN_LABEL_PX * k).toFixed(1)}px">${esc(fmt(r.value, ''))}</text>`,
            )
            .join('')
        : '';
    const drawn = scene.series
      .map((s) => {
        const i = series.findIndex((x) => x.key === s.key);
        const color = colors[i];
        const cfg = s.config;
        const filled = cfg.fill ?? (c.fill !== false && cfg.source !== 'target');
        const dash = cfg.dash ?? (cfg.source === 'target' ? '6 4' : '');
        const area =
          filled && ctx.visible('area')
            ? `<path class="rd-area ${ctx.anim('area')}" data-key="a${s.key}" d="${s.d}" style="${esc(`${cfg.fill_opacity === undefined ? '' : `fill-opacity:${cfg.fill_opacity};`}${svgStyle(ctx, 'area', undefined, color)}`)}"></path>`
            : '';
        const w = cfg.width === undefined ? '' : `stroke-width:${cfg.width};`;
        const line = ctx.visible('line')
          ? `<path class="rd-line ${ctx.anim('line')}" data-key="l${s.key}" d="${s.d}" style="${esc(`${w}${dash ? `stroke-dasharray:${dash};` : ''}${svgStyle(ctx, 'line', undefined, color)}`)}"></path>`
          : '';
        const dots =
          c.markers !== false && ctx.visible('marker')
            ? s.points
                .map(
                  (p, k) =>
                    `<circle class="rd-marker" data-key="m${s.key}${k}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${ctx.style('marker').width ?? 3.2}" style="${esc(svgStyle(ctx, 'marker', undefined, color))}"></circle>`,
                )
                .join('')
            : '';
        return `<g class="rd-series" data-key="g${s.key}">${area}${line}${dots}</g>`;
      })
      .join('');
    const hits = scene.axes
      .map((a, k) => {
        const lines = scene.series.map((s) => `${s.name}: ${fmt(s.values[k], a.unit)}`);
        return `<line class="rd-hit" data-key="h${a.key}" x1="${CX}" y1="${CY}" x2="${a.end.x.toFixed(1)}" y2="${a.end.y.toFixed(1)}" data-tip="${tipOf(a.name, ...lines)}"></line>`;
      })
      .join('');
    const labels =
      c.labels === 'none' || !ctx.visible('axis_label')
        ? ''
        : scene.axes
            .map((a, i) => {
              const first = scene.series[0]?.values[i] ?? null;
              const name = numbered
                ? String(i + 1)
                : a.name.length > MAX_LABEL_CHARS
                  ? `${a.name.slice(0, MAX_LABEL_CHARS - 1)}...`
                  : a.name;
              const two = c.labels === 'name_value' && !numbered;
              const line = fu * 1.15;
              const top = a.label.anchor === 'middle' && Math.cos(a.angle) >= 0;
              const base =
                a.label.y + (a.label.anchor === 'middle' ? (Math.cos(a.angle) < 0 ? 10 : 0) : 4);
              const y = base - (two && top ? line : 0);
              const x = a.label.x.toFixed(1);
              const value = two
                ? `<tspan class="v" x="${x}" dy="${line.toFixed(1)}">${esc(fmt(first, a.unit))}</tspan>`
                : '';
              return `<text class="rd-label" data-key="t${a.key}" x="${x}" y="${y.toFixed(1)}" text-anchor="${a.label.anchor}" style="${esc(svgStyle(ctx, 'axis_label', undefined, 'currentColor'))};font-size:${fu.toFixed(1)}px">${esc(name)}${value}</text>`;
            })
            .join('');
    const aria = `Radar chart: ${scene.axes.map((a) => a.name).join(', ')}`;
    return `<svg class="sh-svg rd-svg" viewBox="0 0 ${VB_W} ${VB_H}" role="img" aria-label="${esc(aria)}">${rings}${spokes}${ringLabels}${drawn}${hits}${labels}</svg>`;
  }
}

/** The rings that get a value: every ring while their text fits between two rings, else every second, third... counted from the outer ring. */
function ringsToLabel<T extends { value: number }>(
  rings: readonly T[],
  k: number,
  radius: number,
): T[] {
  const finite = rings.filter((r) => Number.isFinite(r.value));
  const step = Math.max(
    1,
    Math.ceil((1.25 * Math.max(9, 11 * k)) / (radius / Math.max(1, finite.length))),
  );
  return finite.filter((_, i) => (finite.length - 1 - i) % step === 0);
}

defineCard(DoshyRadar);
