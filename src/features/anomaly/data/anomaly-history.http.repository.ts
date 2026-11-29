import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { within } from '@/core/utils/request-timeout.utils';
import type { IAnomalyHistoryClient } from '@/features/anomaly/domain/anomaly-history.http.repository.interface';
import { DEFAULT_DAYS, parseAnomalyWire, type AnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

const HISTORY_TIMEOUT_MS = 45_000; // the server may be asking the recorder for weeks of history

@injectable()
export class AnomalyHistoryHttpRepository implements IAnomalyHistoryClient {
  async read(entities: readonly string[], fresh: boolean, signal: AbortSignal): Promise<AnomalyWire> {
    const query = new URLSearchParams({ entities: entities.join(','), days: String(DEFAULT_DAYS) });
    if (fresh) query.set('fresh', '1');
    const res = await haFetch(`/api/ha/anomalies?${query}`, {
      cache: 'no-store',
      signal: within(HISTORY_TIMEOUT_MS, signal),
    });
    const body: unknown = await res.json();
    if (!res.ok)
      throw new Error(
        isRecord(body) && typeof body.error === 'string' ? body.error : `History answered ${res.status}`,
      );
    return parseAnomalyWire(body);
  }
}
