import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { within } from '@/core/utils/request-timeout.utils';
import type {
  HistoryOptions,
  HistoryResult,
  IHistoryRepository,
} from '@/features/live/domain/history.repository.interface';

/** The server gives Home Assistant 30 s for a history query (src/app/api/ha/history/route.ts): its answer, or its error, arrives before this. */
const HISTORY_TIMEOUT_MS = 40_000;

@injectable()
export class HistoryHttpRepository implements IHistoryRepository {
  async fetchHistory(
    entities: string[],
    hours: number,
    opts: HistoryOptions = {},
  ): Promise<HistoryResult> {
    const q = new URLSearchParams({
      entities: entities.join(','),
      hours: String(hours),
      points: String(opts.points ?? 240),
    });
    if (opts.attrs?.length) q.set('attrs', opts.attrs.join(','));
    const res = await haFetch(`/api/ha/history?${q}`, {
      cache: 'no-store',
      signal: within(HISTORY_TIMEOUT_MS, opts.signal),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
    return res.json();
  }
}
