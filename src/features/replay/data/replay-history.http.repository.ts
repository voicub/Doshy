import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { within } from '@/core/utils/request-timeout.utils';
import type { IReplayHistoryRepository } from '@/features/replay/domain/replay-history.repository.interface';
import {
  parseReplay,
  type ReplayHours,
  type Timeline,
} from '@/features/replay/domain/timeline.utils';

/** The server gives Home Assistant 30 s (src/app/api/ha/history/replay/route.ts): its answer, or its error, arrives before this. */
const LOAD_TIMEOUT_MS = 40_000;

@injectable()
export class ReplayHistoryHttpRepository implements IReplayHistoryRepository {
  async load(
    entities: readonly string[],
    hours: ReplayHours,
    signal: AbortSignal,
  ): Promise<Timeline> {
    const query = new URLSearchParams({ entities: entities.join(','), hours: String(hours) });
    const res = await haFetch(`/api/ha/history/replay?${query}`, {
      cache: 'no-store',
      signal: within(LOAD_TIMEOUT_MS, signal),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
    return parseReplay(await res.json());
  }
}
