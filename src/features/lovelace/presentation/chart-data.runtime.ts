import { errorMessage } from '@/core/utils/guards.utils';
import {
  seriesDataFor,
  type Answers,
  type SeriesData,
} from '@/features/lovelace/domain/lovelace-chart-data.utils';
import {
  sourceFor,
  statFields,
  type SeriesPlan,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import { unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { Hass, SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  periodRange,
  shiftPoints,
  type Period,
  type PeriodRange,
  type StatField,
} from '@/features/lovelace/domain/lovelace-series.utils';
import { fetchHistory, fetchStatistics } from '@/features/lovelace/presentation/history.runtime';

// Fetching what the chart draws: history for short windows, long-term statistics for month and year (or when asked), the previous period too when comparing. The answers are
// cached by history.runtime; here they are read into series data.

export type ChartData = {
  signature: string;
  period: Period;
  from: number;
  to: number;
  bucketMs: number;
  fetchedAt: number;
  series: Record<string, SeriesData>;
  /** the previous period moved onto this one, per series key */ prev: Record<
    string,
    SeriesPoint[]
  >;
};

export type ChartRequest = {
  series: readonly SeriesPlan[];
  period: Period;
  source: unknown;
  compare: boolean;
  signature: string;
  now: number;
};

async function answersFor(
  hass: Hass,
  series: readonly SeriesPlan[],
  req: ChartRequest,
  r: PeriodRange,
): Promise<Answers> {
  const hist = series.filter((s) => sourceFor(req.source, req.period, s) === 'history');
  const stat = series.filter((s) => sourceFor(req.source, req.period, s) === 'statistics');
  const types = [
    ...new Set<StatField>(
      stat.flatMap((s) => [...statFields(s), ...(s.band ? (['min', 'max'] as const) : [])]),
    ),
  ];
  const needAttrs = hist.some((s) => s.attribute);
  const [history, stats] = await Promise.all([
    hist.length
      ? fetchHistory(hass, [...new Set(hist.map((s) => s.entity))], r.from, r.to, {
          noAttributes: !needAttrs,
        })
      : undefined,
    stat.length
      ? fetchStatistics(
          hass,
          [...new Set(stat.map((s) => s.entity))],
          r.from,
          r.to,
          r.statPeriod,
          types,
        )
      : undefined,
  ]);
  return { history, stats };
}

/** The data of every series for a period. Rejects with a plain sentence when Home Assistant cannot answer. */
export async function loadChart(hass: Hass, req: ChartRequest): Promise<ChartData> {
  const range = periodRange(req.period, req.now, 0);
  const prevRange = req.compare ? periodRange(req.period, req.now, 1) : null;
  try {
    const [cur, prevAnswers] = await Promise.all([
      answersFor(hass, req.series, req, range),
      prevRange ? answersFor(hass, req.series, req, prevRange) : Promise.resolve(undefined),
    ]);
    const series: Record<string, SeriesData> = {};
    const prev: Record<string, SeriesPoint[]> = {};
    for (const s of req.series) {
      const source = sourceFor(req.source, req.period, s);
      const unit = unitOf(hass.states[s.entity]);
      series[s.key] = seriesDataFor(s, source, cur, range, unit);
      if (prevRange && prevAnswers)
        prev[s.key] = shiftPoints(
          seriesDataFor(s, source, prevAnswers, prevRange, unit).points,
          range.to - prevRange.to,
        );
    }
    return {
      signature: req.signature,
      period: req.period,
      from: range.from,
      to: range.to,
      bucketMs: range.bucketMs,
      fetchedAt: Date.now(),
      series,
      prev,
    };
  } catch (e) {
    throw new Error(`Home Assistant could not give the history (${errorMessage(e)}).`);
  }
}

/** How long data stays fresh before the card asks again (ms): short windows move quickly, long ones barely. */
export const FRESH_MS: Record<Period, number> = {
  hour: 60_000,
  day: 120_000,
  week: 600_000,
  month: 1_800_000,
  year: 3_600_000,
};
