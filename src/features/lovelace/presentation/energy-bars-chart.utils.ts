import {
  barPath,
  layoutBars,
  stacksOf,
  type BarKey,
  type BarMode,
  type PlacedSegment,
  type Stack,
} from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  chooseEnergyUnit,
  energyLabel,
  energyNumber,
  percentText,
  type EnergyUnitChoice,
} from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import {
  bucketLabel,
  bucketTitle,
  labelStep,
  periodKey,
  zoomTarget,
  type StatsPeriod,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import type { StatsSummary } from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import type { StatsBucket } from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import { ENERGY_COLORS } from '@/features/lovelace/presentation/energy-stats-styles.constants';

// The bar chart of the energy bars card as an SVG string: grid, axes, the stacked bars (one path per segment, styled through its element), a transparent hit area per bucket that
// carries the tooltip and the zoom, and the marker of the current bucket. The geometry is lovelace-energy-stats-bars.utils.ts.

export const BAR_ELEMENT: Record<BarKey, string> = {
  consumption: 'bar_consumption',
  solar: 'bar_solar',
  import: 'bar_import',
  export: 'bar_export',
  battery: 'bar_battery',
  batteryIn: 'bar_battery',
};
export const BAR_LABEL: Record<BarKey, string> = {
  consumption: 'Consumption',
  solar: 'Solar',
  import: 'Grid import',
  export: 'Grid export',
  battery: 'Battery discharge',
  batteryIn: 'Battery charge',
};
const BAR_DEFAULT: Record<BarKey, string> = {
  consumption: ENERGY_COLORS.consumption,
  solar: ENERGY_COLORS.solar,
  import: ENERGY_COLORS.import,
  export: ENERGY_COLORS.export,
  battery: ENERGY_COLORS.battery,
  batteryIn: ENERGY_COLORS.battery,
};
const MIN_LABEL_PX = { day: 22, week: 34, month: 17, year: 30 } as const;
const ROUND = 4;

export type ChartInput = {
  ctx: CardContext;
  width: number;
  height: number;
  period: StatsPeriod;
  buckets: readonly StatsBucket[];
  summary: StatsSummary;
  mode: BarMode;
  unit: EnergyUnitChoice;
  hidden: ReadonlySet<BarKey>;
  zoomable: boolean;
  now: number;
  locale?: string;
  /** the pointer is a finger: the first tap shows the tooltip, the second zooms */ touch?: boolean;
};

/** The colour a bar key is drawn in: its element's colour, else the default of the key. */
export const barColor = (ctx: CardContext, key: BarKey): string =>
  colorValue(ctx.style(BAR_ELEMENT[key]).color) || BAR_DEFAULT[key];

/** The keys a mode can draw (for the legend). */
export function keysOfMode(
  mode: BarMode,
  has: { import: boolean; solar: boolean; battery: boolean; export: boolean },
): BarKey[] {
  if (mode === 'consumption') return ['consumption'];
  if (mode === 'production') return ['solar'];
  return [
    ...(has.import ? (['import'] as const) : []),
    ...(has.solar ? (['solar'] as const) : []),
    ...(has.battery ? (['battery'] as const) : []),
    ...(has.export ? (['export'] as const) : []),
  ];
}

function segmentPath(
  s: PlacedSegment,
  maxWidth: number | undefined,
): { d: string; x: number; w: number } {
  const w = maxWidth && maxWidth > 0 ? Math.min(s.w, maxWidth) : s.w;
  const x = s.x + (s.w - w) / 2;
  return { d: barPath(x, s.y, w, s.h, Math.min(ROUND, w / 2), s.round), x, w };
}

function defsFor(ctx: CardContext, keys: ReadonlySet<BarKey>): string {
  let out = '';
  for (const key of new Set([...keys].map((k) => BAR_ELEMENT[k]))) {
    const s = ctx.style(key);
    if (!s.gradient) continue;
    const base =
      key === 'bar_battery'
        ? barColor(ctx, 'battery')
        : barColor(
            ctx,
            (Object.keys(BAR_ELEMENT) as BarKey[]).find((k) => BAR_ELEMENT[k] === key) ?? 'solar',
          );
    const to = colorValue(s.gradient_to);
    out += `<linearGradient id="es-g-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(base)}"/><stop offset="1" stop-color="${esc(to || base)}" stop-opacity="${to ? 1 : 0.28}"/></linearGradient>`;
  }
  return out ? `<defs>${out}</defs>` : '';
}

const tipOf = (i: ChartInput, bucket: number): string => {
  const b = i.summary.buckets[bucket];
  const e = (kwh: number) => energyLabel(kwh, i.unit, i.locale);
  const lines = [bucketTitle(i.period.unit, i.buckets[bucket], i.locale)];
  if (i.mode === 'consumption') lines.push(`Consumption: ${e(b.flows.home)}`);
  else if (i.mode === 'production') lines.push(`Solar: ${e(b.solar)}`);
  else {
    lines.push(`Consumption: ${e(b.flows.home)}`);
    if (b.solar > 0) lines.push(`Solar: ${e(b.solar)}`);
    if (b.gridImport > 0) lines.push(`Grid import: ${e(b.gridImport)}`);
    if (b.batteryOut > 0) lines.push(`Battery discharge: ${e(b.batteryOut)}`);
    if (b.gridExport > 0) lines.push(`Grid export: ${e(b.gridExport)}`);
    if (b.batteryIn > 0) lines.push(`Battery charge: ${e(b.batteryIn)}`);
  }
  const ss = b.flows.home > 0 ? b.flows.solarToHome + b.flows.batteryToHome : null;
  if (ss !== null && (b.solar > 0 || b.batteryOut > 0))
    lines.push(`Self-sufficiency: ${percentText(ss / b.flows.home)}`);
  if (i.zoomable && zoomTarget(i.period.unit, i.buckets[bucket]))
    lines.push(i.touch ? 'Tap again to zoom in' : 'Click to zoom in');
  return lines.join('\n');
};

export function chartHtml(i: ChartInput): string {
  const { ctx } = i;
  const showY = ctx.visible('axis_y');
  const showX = ctx.visible('axis_x');
  const visibleKeys = (Object.keys(BAR_ELEMENT) as BarKey[]).filter(
    (k) => ctx.visible(BAR_ELEMENT[k]) && !i.hidden.has(k),
  );
  const allowed = new Set(visibleKeys);
  const stacks: Stack[][] = i.summary.buckets.map((b) =>
    stacksOf(i.mode, b).map((s) => ({
      pos: s.pos.filter((x) => allowed.has(x.key)),
      neg: s.neg.filter((x) => allowed.has(x.key)),
    })),
  );
  const top = Math.max(0, ...stacks.flat().map((s) => s.pos.reduce((a, x) => a + x.v, 0)));
  const depth = Math.max(0, ...stacks.flat().map((s) => s.neg.reduce((a, x) => a + x.v, 0)));
  const { unit, perUnit } = chooseEnergyUnit(Math.max(top, depth), i.unit);
  const widths = (Object.keys(BAR_ELEMENT) as BarKey[])
    .map((k) => ctx.style(BAR_ELEMENT[k]).width)
    .filter((w): w is number => typeof w === 'number' && w > 0);
  const maxBar = widths.length ? Math.max(...widths) : undefined;
  const padL = showY ? 38 : 4;
  const padB = showX ? 20 : 4;
  const padT = showY ? 18 : 8;
  const box = {
    x: padL,
    y: padT,
    w: Math.max(40, i.width - padL - 4),
    h: Math.max(60, i.height - padT - padB),
  };
  const layout = layoutBars(stacks, box, {
    maxBar: maxBar ?? 56,
    ticks: (i.height < 170 ? 3 : 4) + (depth > 0 ? 3 : 0),
  });

  const grid = layout.ticks
    .map(
      (t) =>
        `<line ${t.v === 0 ? 'class="es-grid es-zero"' : 'class="es-grid"'} x1="${box.x}" x2="${box.x + box.w}" y1="${t.y.toFixed(1)}" y2="${t.y.toFixed(1)}" style="${esc(styleToSvg(ctx.style('grid')))}"/>`,
    )
    .join('');
  const yStyle = esc(styleToSvg(ctx.style('axis_y')));
  const yLabels = showY
    ? layout.ticks
        .map(
          (t) =>
            `<text class="es-ay" x="${box.x - 6}" y="${(t.y + 3.5).toFixed(1)}" text-anchor="end" style="${yStyle}">${esc(energyNumber(t.v, perUnit, i.locale))}</text>`,
        )
        .join('')
    : '';
  const unitLabel = showY
    ? `<text class="es-ay es-au" x="${box.x - 6}" y="${(box.y - 8).toFixed(1)}" text-anchor="end" style="${yStyle}">${unit}</text>`
    : '';

  const step = labelStep(i.buckets.length, box.w, MIN_LABEL_PX[i.period.unit]);
  const xStyle = esc(styleToSvg(ctx.style('axis_x')));
  const xLabels = showX
    ? i.buckets
        .map((b, n) =>
          n % step === 0
            ? `<text class="es-ax${b.start > i.now ? ' future' : ''}" x="${(layout.slots[n].x + layout.slots[n].w / 2).toFixed(1)}" y="${(box.y + box.h + 14).toFixed(1)}" text-anchor="middle" style="${xStyle}">${esc(bucketLabel(i.period.unit, b, i.locale))}</text>`
            : '',
        )
        .join('')
    : '';

  const used = new Set<BarKey>();
  const bars = layout.bars
    .map((bar) =>
      bar.segments
        .map((s) => {
          used.add(s.key);
          const style = ctx.style(BAR_ELEMENT[s.key]);
          const p = segmentPath(s, style.width);
          if (!p.d) return '';
          const dash = style.dash
            ? `;stroke:var(--dc-c);stroke-width:1;stroke-dasharray:${esc(style.dash)}`
            : '';
          const fill = style.gradient ? `;fill:url(#es-g-${BAR_ELEMENT[s.key]})` : '';
          const svg = styleToSvg(
            {
              ...style,
              width: undefined,
              dash: undefined,
              fill: style.fill ?? (s.key === 'batteryIn' ? 0.6 : undefined),
            },
            {
              stroke:
                BAR_DEFAULT[s.key] === ENERGY_COLORS.consumption
                  ? 'var(--ml-accent)'
                  : BAR_DEFAULT[s.key],
            },
          );
          return `<path class="es-seg${s.y >= layout.zero - 0.01 ? ' neg' : ''} ${ctx.anim(BAR_ELEMENT[s.key])}" d="${p.d}" style="--i:${bar.bucket};${esc(svg)}${dash}${fill}"/>`;
        })
        .join(''),
    )
    .join('');

  const nowIdx = i.buckets.findIndex((b) => i.now >= b.start && i.now < b.end);
  const nowMark =
    nowIdx >= 0
      ? `<rect class="es-now" x="${layout.slots[nowIdx].x.toFixed(1)}" y="${box.y}" width="${layout.slots[nowIdx].w.toFixed(1)}" height="${box.h}" rx="4"/>`
      : '';
  const hits = i.buckets
    .map((b, n) => {
      const slot = layout.slots[n];
      const target = i.zoomable ? zoomTarget(i.period.unit, b) : null;
      const title = bucketTitle(i.period.unit, b, i.locale);
      return `<rect class="es-bar-hit${target ? ' zoom' : ''}" x="${slot.x.toFixed(1)}" y="${box.y}" width="${slot.w.toFixed(1)}" height="${box.h}" data-tip="${esc(tipOf(i, n))}"${target ? ` data-es="zoom:${b.start}" role="button" tabindex="0" aria-label="${esc(`${title}, zoom in`)}"` : ` role="img" aria-label="${esc(title)}"`}/>`;
    })
    .join('');

  return (
    `<svg class="es-chart" viewBox="0 0 ${i.width.toFixed(0)} ${i.height.toFixed(0)}" width="${i.width.toFixed(0)}" height="${i.height.toFixed(0)}" role="group" aria-label="Energy per ${i.period.unit === 'day' ? 'hour' : i.period.unit === 'year' ? 'month' : 'day'}">` +
    `${defsFor(ctx, used)}${grid}${yLabels}${unitLabel}${xLabels}${nowMark}` +
    `<g class="es-bars" data-key="${esc(periodKey(i.period))}-${esc(i.mode)}-${visibleKeys.join('')}-${perUnit}">${bars}</g>${hits}</svg>`
  );
}
