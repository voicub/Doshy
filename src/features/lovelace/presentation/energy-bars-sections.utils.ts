import type { BarKey } from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  co2Grams,
  co2Text,
  deltaText,
  energyCost,
  energyLabel,
  moneyText,
  percentText,
  type EnergyUnitChoice,
} from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import type { StatsUnit } from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import {
  comparePeriods,
  risingIsGood,
  summarize,
  type DeltaMetric,
  type EnergySeriesLike,
  type StatsSummary,
} from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { BAR_LABEL, barColor } from '@/features/lovelace/presentation/energy-bars-chart.utils';
import {
  deltaHtml,
  energyParts,
  ringHtml,
  tileHtml,
} from '@/features/lovelace/presentation/energy-bars-parts.utils';

// The sections around the bar chart: legend, rings, totals tiles (with cost and CO2) and the comparison chip. Each is a function of the context and plain numbers.

export type Has = { import: boolean; solar: boolean; battery: boolean; export: boolean };

const METRIC_LABEL: Record<DeltaMetric, string> = {
  consumption: 'Consumption',
  solar: 'Solar',
  import: 'Grid import',
  export: 'Grid export',
};

/** The legend: one button per series that hides and shows it. */
export function legendHtml(ctx: CardContext, keys: BarKey[], off: ReadonlySet<BarKey>): string {
  const items = keys
    .filter((k) => ctx.visible(k === 'batteryIn' ? 'bar_battery' : `bar_${k}`))
    .map(
      (k) =>
        `<button type="button" class="${cx('es-leg', off.has(k) && 'off')}" data-es="legend:${k}" aria-pressed="${!off.has(k)}"><span class="es-dot" style="--dc-c:${esc(barColor(ctx, k))}"></span>${esc(BAR_LABEL[k])}</button>`,
    )
    .join('');
  return `<div ${ctx.at('legend', 'es-legend')}>${items}</div>`;
}

/** The two rings: self-sufficiency (when there is solar or a battery) and self-consumption (when there was solar). */
export function ringsHtml(ctx: CardContext, s: StatsSummary, size: number, has: Has): string {
  const independent =
    has.solar || has.battery
      ? ringHtml(ctx, {
          element: 'ring_self_sufficiency',
          share: s.selfSufficiency,
          color: 'var(--ml-accent)',
          label: 'Self-sufficiency',
          size,
          tip: `Self-sufficiency\n${percentText(s.selfSufficiency)} of your use came from solar and battery.`,
        })
      : '';
  const own =
    s.totals.solar > 0
      ? ringHtml(ctx, {
          element: 'ring_self_consumption',
          share: s.selfConsumption,
          color: 'var(--ml-accent2)',
          label: 'Self-consumption',
          size,
          tip: `Self-consumption\n${percentText(s.selfConsumption)} of your solar energy was used at home or stored.`,
        })
      : '';
  return independent || own ? `<div class="es-rings">${independent}${own}</div>` : '';
}

export type TilesInput = {
  unit: EnergyUnitChoice;
  showCost: boolean;
  showCo2: boolean;
  prices: { buy: number | null; sell: number | null };
  /** grams of CO2 per kWh, or null */ intensity: number | null;
  currency?: string;
  locale?: string;
  has: Has;
};

/** The totals tiles: home use, the sources that exist, then cost and CO2 when their inputs are known. */
export function tilesHtml(ctx: CardContext, s: StatsSummary, o: TilesInput): string {
  const t = s.totals;
  const e = (kwh: number) => energyLabel(kwh, o.unit, o.locale);
  const one = (label: string, kwh: number, color: string, tip?: string) => {
    const p = energyParts(kwh, o.unit);
    return tileHtml(ctx, { element: 'total', label, color, value: p.value, unit: p.unit, tip });
  };
  const parts = [
    one('Home use', t.home, colorValue(ctx.style('bar_consumption').color) || 'var(--ml-accent)'),
  ];
  if (o.has.solar) parts.push(one('Solar', t.solar, barColor(ctx, 'solar')));
  if (o.has.import) parts.push(one('Grid import', t.gridImport, barColor(ctx, 'import')));
  if (o.has.export) parts.push(one('Grid export', t.gridExport, barColor(ctx, 'export')));
  if (o.has.battery)
    parts.push(
      one(
        'Battery',
        t.batteryOut,
        barColor(ctx, 'battery'),
        `Discharged ${e(t.batteryOut)}\nCharged ${e(t.batteryIn)}`,
      ),
    );
  const cost = energyCost(t.gridImport, t.gridExport, o.prices.buy, o.prices.sell);
  if (o.showCost && cost !== null)
    parts.push(
      tileHtml(ctx, {
        element: 'cost',
        label: 'Cost',
        color: '',
        value: null,
        plain: moneyText(cost, o.currency, o.locale),
        icon: 'mdi:cash',
        tip: `Import ${e(t.gridImport)} at ${o.prices.buy ?? 0} per kWh\nExport ${e(t.gridExport)} at ${o.prices.sell ?? 0} per kWh`,
      }),
    );
  if (o.showCo2 && o.intensity !== null)
    parts.push(
      tileHtml(ctx, {
        element: 'co2',
        label: 'CO2',
        color: '',
        value: null,
        plain: co2Text(co2Grams(t.gridImport, o.intensity), o.locale),
        icon: 'mdi:molecule-co2',
        tip: `From the grid: ${co2Text(co2Grams(t.gridImport, o.intensity), o.locale)}\nAvoided by solar: ${co2Text(co2Grams(s.flows.solarToHome, o.intensity), o.locale)}\nAt ${Math.round(o.intensity)} g per kWh`,
      }),
    );
  return `<div class="es-tiles">${parts.join('')}</div>`;
}

export type DeltaChipInput = {
  metric: DeltaMetric;
  unit: EnergyUnitChoice;
  periodUnit: StatsUnit;
  /** buckets of the current period that have happened */ elapsed: number;
  locale?: string;
};

/** The comparison chip, or '' when there is nothing to compare with. */
export function deltaChipHtml(
  ctx: CardContext,
  cur: StatsSummary,
  prev: EnergySeriesLike & { buckets: readonly unknown[] },
  o: DeltaChipInput,
): string {
  const { pct, current, previous } = comparePeriods(
    cur,
    summarize(prev, prev.buckets.length),
    o.metric,
    o.elapsed,
  );
  if (pct === null) return '';
  const e = (kwh: number) => energyLabel(kwh, o.unit, o.locale);
  const good = risingIsGood(o.metric) ? pct > 0 : pct < 0;
  return deltaHtml(
    ctx,
    {
      pct,
      good,
      unitName: o.periodUnit,
      tip: `${METRIC_LABEL[o.metric]}: ${e(current)} against ${e(previous)}`,
    },
    deltaText(pct, o.locale),
  );
}
