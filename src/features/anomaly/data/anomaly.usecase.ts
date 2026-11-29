import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { ANOMALY_CACHE_MAX, ANOMALY_CACHE_MS } from '@/features/anomaly/domain/anomaly.constants';
import { parseAnomalyQuery } from '@/features/anomaly/domain/anomaly-history.utils';
import type { IAnomalyHistoryGateway } from '@/features/anomaly/domain/anomaly-history.gateway.interface';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';
import type {
  AnomalyReply,
  IAnomalyUseCase,
} from '@/features/anomaly/domain/anomaly.usecase.interface';
import type { AnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

@injectable()
export class AnomalyUseCase implements IAnomalyUseCase {
  // Weeks of history change slowly; "Check now" in the panel asks for a fresh answer with `fresh=1`.
  private readonly cache = ttlCache<AnomalyWire>(ANOMALY_CACHE_MS, ANOMALY_CACHE_MAX);

  constructor(
    @inject(ANOMALY_TYPES.HistoryGateway) private readonly gateway: IAnomalyHistoryGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async history(req: Request): Promise<AnomalyReply> {
    const params = new URL(req.url).searchParams;
    const q = parseAnomalyQuery(params);
    if (!q.ok) return q;
    const home = this.ha.resolve(req);
    const key = `${home.id}|${[...q.entities].sort().join(',')}|${q.days}`;
    const wire = await this.cache.get(
      key,
      () => this.gateway.read(home, q.entities, q.days, Date.now()),
      { fresh: params.get('fresh') === '1' },
    );
    return { ok: true, wire };
  }
}
