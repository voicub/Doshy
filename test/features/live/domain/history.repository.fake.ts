import { FakeBase } from '@test/support/fake-base';
import type {
  HistoryOptions,
  HistoryResult,
  IHistoryRepository,
} from '@/features/live/domain/history.repository.interface';
import type { Series } from '@/features/live/domain/stats.utils';

const HOUR_MS = 3_600_000;

/**
 * The history the server would give: `series` maps an entity id, or `entity|attr`, to its series. A query gets the series of the entities it asks for,
 * plus the `entity|attr` ones of the attributes it asks for. The window ends at `to` and lasts `hours`.
 */
export class FakeHistoryRepository
  extends FakeBase<keyof IHistoryRepository>
  implements IHistoryRepository
{
  constructor(
    private readonly series: Record<string, Series> = {},
    private readonly to = Date.UTC(2025, 0, 2, 12),
  ) {
    super();
  }

  async fetchHistory(
    entities: string[],
    hours: number,
    opts: HistoryOptions = {},
  ): Promise<HistoryResult> {
    await this.enter('fetchHistory', [entities, hours, opts]);
    const wanted = new Set([
      ...entities,
      ...entities.flatMap((e) => (opts.attrs ?? []).map((a) => `${e}|${a}`)),
    ]);
    const series = Object.fromEntries(
      Object.entries(this.series).filter(([key]) => wanted.has(key)),
    );
    return { from: this.to - hours * HOUR_MS, to: this.to, series };
  }
}
