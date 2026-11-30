import type { Hass, SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  HARD_CAP,
  historyRows,
  numericPoints,
  periodRange,
  statPoints,
  type Period,
} from '@/features/lovelace/domain/lovelace-series.utils';
import {
  fetchHistory,
  fetchStatistics,
  type StatPeriod,
} from '@/features/lovelace/presentation/history.runtime';

// What the gauge family needs from the recorder: the numeric series of several entities over a period, with ONE request for all of them. Cached by the shared runtime; this class
// only remembers the answer of the last request of a card, tells the card when it arrives and re-asks when it is older than `refreshMs`.

export type SeriesSource = 'auto' | 'history' | 'statistics';
export type LoadSpec = {
  ids: readonly string[];
  period: Period;
  source: SeriesSource;
  /** force this statistics period (an hourly profile) */ statPeriod?: StatPeriod;
};

const DEFAULT_REFRESH = 60_000;
const STAT_FROM: Period[] = ['week', 'month', 'year'];

/** Statistics suit long periods; history suits short ones (and entities that have no statistics). */
export const wantsStatistics = (
  spec: Pick<LoadSpec, 'period' | 'source' | 'statPeriod'>,
): boolean =>
  spec.source === 'statistics' ||
  (spec.source === 'auto' && (STAT_FROM.includes(spec.period) || spec.statPeriod !== undefined));

const keyOf = (s: LoadSpec): string =>
  `${[...s.ids].sort().join(',')}|${s.period}|${s.source}|${s.statPeriod ?? ''}`;

export class SeriesLoader {
  private data = new Map<string, SeriesPoint[]>();
  private key = '';
  private at = 0;
  private busy = false;
  /** the window of the data held now */ range = { from: 0, to: 0 };
  /** the last request failed (the card says so instead of drawing nothing) */ failed = false;
  /** a first answer has arrived for the current request */ ready = false;

  constructor(private readonly changed: () => void) {}

  points(id: string): SeriesPoint[] {
    return this.data.get(id) ?? [];
  }

  /** Ask for the series when the request differs from the last one or the answer is older than `refreshMs`. Returns at once; `changed` fires when data arrives. */
  ensure(hass: Hass | undefined, spec: LoadSpec, refreshMs = DEFAULT_REFRESH): void {
    if (!hass || !spec.ids.length) return;
    const key = keyOf(spec);
    const stale = Date.now() - this.at > refreshMs;
    if (this.busy || (key === this.key && !stale)) return;
    if (key !== this.key) {
      this.key = key;
      this.ready = false;
      this.data = new Map();
    }
    this.busy = true;
    this.at = Date.now();
    void this.load(hass, spec).finally(() => {
      this.busy = false;
      this.changed();
    });
  }

  private async load(hass: Hass, spec: LoadSpec): Promise<void> {
    const now = Date.now();
    const r = periodRange(spec.period, now);
    try {
      const next = new Map<string, SeriesPoint[]>();
      if (wantsStatistics(spec)) {
        const answer = await fetchStatistics(
          hass,
          spec.ids,
          r.from,
          r.to,
          spec.statPeriod ?? r.statPeriod,
          ['mean'],
        );
        for (const id of spec.ids) next.set(id, statPoints(answer, id, 'mean'));
      }
      const missing = spec.ids.filter((id) => !next.get(id)?.length);
      if (missing.length) {
        const answer = await fetchHistory(hass, missing, r.from, r.to);
        for (const id of missing)
          next.set(id, numericPoints(historyRows(answer, id)).slice(-HARD_CAP));
      }
      this.data = next;
      this.range = { from: r.from, to: r.to };
      this.failed = false;
    } catch (e) {
      console.warn('doshy: history could not be read', e);
      this.failed = true;
    }
    this.ready = true;
  }
}
