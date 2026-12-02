import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { within } from '@/core/utils/request-timeout.utils';
import type { ISeriesRepository } from '@/features/time-machine/domain/series.repository.interface';
import {
  DEFAULT_SERIES_POINTS,
  parseSeriesBundle,
  type SeriesBundle,
  type SeriesRequest,
} from '@/features/time-machine/domain/series.model';

/** The server gives Home Assistant 30 s (src/app/api/ha/series/route.ts): its answer, or its error, arrives before this. */
const LOAD_TIMEOUT_MS = 40_000;

@injectable()
export class SeriesHttpRepository implements ISeriesRepository {
  async load(req: SeriesRequest, signal?: AbortSignal): Promise<SeriesBundle> {
    const q = new URLSearchParams({
      entities: req.entities.join(','),
      from: String(Math.round(req.from)),
      to: String(Math.round(req.to)),
      points: String(req.points ?? DEFAULT_SERIES_POINTS),
    });
    const res = await haFetch(`/api/ha/series?${q}`, {
      cache: 'no-store',
      signal: within(LOAD_TIMEOUT_MS, signal),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
    return parseSeriesBundle(await res.json());
  }
}
