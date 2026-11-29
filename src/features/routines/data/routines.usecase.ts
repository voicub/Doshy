import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { parseRoutinesQuery } from '@/features/routines/domain/routines-history.utils';
import type { RoutinesWire } from '@/features/routines/domain/routines-wire.utils';
import type { IRoutinesGateway } from '@/features/routines/domain/routines.gateway.interface';
import { ROUTINES_TYPES } from '@/features/routines/domain/routines.types';
import type {
  IRoutinesUseCase,
  RoutinesAnswer,
} from '@/features/routines/domain/routines.usecase.interface';

const CACHE_MS = 10 * 60_000; // weeks of history change slowly; "Scan again" in the panel asks for a fresh answer with `fresh=1`
const CACHE_MAX = 4;

@injectable()
export class RoutinesUseCase implements IRoutinesUseCase {
  private readonly cache = ttlCache<RoutinesWire>(CACHE_MS, CACHE_MAX);

  constructor(
    @inject(ROUTINES_TYPES.Gateway) private readonly gateway: IRoutinesGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  /**
   * The state changes of the asked-for devices over the last 7 to 30 days (`entities`, `days`), the home's time zone and place, and what its automations already do
   * (see src/features/routines/domain/routines-wire.utils.ts for the format). Cached 10 minutes per home and list of devices.
   */
  async load(req: Request, searchParams: URLSearchParams): Promise<RoutinesAnswer> {
    const q = parseRoutinesQuery(searchParams);
    if (!q.ok) return { ok: false, status: 400, error: q.error };
    const home = this.ha.resolve(req);
    const key = `${home.id}|${[...q.entities].sort().join(',')}|${q.days}`;
    const wire = await this.cache.get(key, () => this.gateway.load(home, q.entities, q.days, Date.now()), {
      fresh: searchParams.get('fresh') === '1',
    });
    return { ok: true, wire };
  }
}
