import type { Hass, SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  downsample,
  historyRows,
  numericPoints,
} from '@/features/lovelace/domain/lovelace-series.utils';
import { fetchHistory } from '@/features/lovelace/presentation/history.runtime';

// One history request for all the sensors of a card, read into small series for sparklines and trends. Refreshed at most every five minutes.

const REFRESH_MS = 5 * 60_000;
const HOUR = 3_600_000;
const SPARK_PX = 90;

export class SparkSeries {
  private points = new Map<string, SeriesPoint[]>();
  private key = '';
  private at = 0;
  private loading = false;

  get(id: string): SeriesPoint[] {
    return this.points.get(id) ?? [];
  }

  /** Ask for `ids` over `hours` if the request is new or older than five minutes; `done` is called when the answer is in. Never runs two requests at once. */
  ensure(hass: Hass, ids: readonly string[], hours: number, done: () => void): void {
    const key = `${ids.join(',')}|${hours}`;
    const now = Date.now();
    if (!ids.length || this.loading || (key === this.key && now - this.at < REFRESH_MS)) return;
    this.loading = true;
    this.key = key;
    this.at = now;
    const to = Math.floor(now / 60_000) * 60_000;
    void fetchHistory(hass, ids, to - hours * HOUR, to, { includeStart: true })
      .then((answer) => {
        this.points = new Map(
          ids.map((id) => [id, downsample(numericPoints(historyRows(answer, id)), SPARK_PX)]),
        );
        done();
      })
      .catch((e: unknown) => console.warn('doshy-sensors: history failed', e))
      .finally(() => {
        this.loading = false;
      });
  }

  reset(): void {
    this.key = '';
    this.points = new Map();
  }
}
