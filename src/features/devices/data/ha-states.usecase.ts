import { inject, injectable } from 'inversify';
import { ENTITY_ID } from '@/core/services/home-assistant/ha-service-call.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { isRecord } from '@/core/utils/guards.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { TOGGLEABLE, domainOf } from '@/features/devices/domain/ha-state.model';
import type { IHaStatesGateway } from '@/features/devices/domain/ha-states.gateway.interface';
import type {
  ActionAnswer,
  IHaStatesUseCase,
  StatesAnswer,
} from '@/features/devices/domain/ha-states.usecase.interface';
import { etagMatches } from '@/features/devices/domain/ha-states.utils';

@injectable()
export class HaStatesUseCase implements IHaStatesUseCase {
  constructor(
    @inject(DEVICES_TYPES.StatesGateway) private readonly gateway: IHaStatesGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  /**
   * Every entity of the home this request is about (`X-Doshy-Home`, else the built-in home), cut down to what the dashboard renders. A poller that sends the ETag back
   * as `If-None-Match` gets `notModified` while nothing changed. This is also the poll that tells the Homes list whether an extra home answers.
   */
  async list(req: Request, ifNoneMatch: string | null): Promise<StatesAnswer> {
    const home = this.ha.resolve(req);
    const { body, etag, staleAt } = await this.gateway.snapshot(home, req);
    const stale = staleAt === undefined ? {} : { staleAt };
    return etagMatches(ifNoneMatch, etag)
      ? { notModified: true, etag, ...stale }
      : { notModified: false, etag, body, ...stale };
  }

  async toggle(req: Request, body: unknown): Promise<ActionAnswer> {
    const entity_id = isRecord(body) ? body.entity_id : undefined;
    if (
      typeof entity_id !== 'string' ||
      !ENTITY_ID.test(entity_id) ||
      !TOGGLEABLE.includes(domainOf(entity_id))
    ) {
      return { ok: false, status: 400, error: 'entity not toggleable' };
    }
    const res = await this.ha.fetchOf(this.ha.resolve(req))('services/homeassistant/toggle', {
      method: 'POST',
      body: JSON.stringify({ entity_id }),
    });
    this.gateway.forget();
    if (!res.ok) return { ok: false, status: 502, error: `Home Assistant HTTP ${res.status}` };
    return { ok: true };
  }

  async service(req: Request, body: unknown): Promise<ActionAnswer> {
    const result = await this.ha.callService(body, this.ha.fetchFor(req));
    this.gateway.forget(); // the dashboard re-reads the states a moment later: that read must not get a copy from before the call
    return result;
  }
}
