import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IHistoryGateway } from '@/features/live/domain/history.gateway.interface';
import type { IHistoryUseCase } from '@/features/live/domain/history.usecase.interface';
import { parseHistoryQuery } from '@/features/live/domain/history-query.utils';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

@injectable()
export class HistoryUseCase implements IHistoryUseCase {
  constructor(
    @inject(LIVE_TYPES.HistoryGateway) private readonly gateway: IHistoryGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async history(req: Request): Promise<Response> {
    const q = parseHistoryQuery(new URL(req.url).searchParams);
    if (!q.ok) return Response.json({ error: q.error }, { status: 400 });
    try {
      const home = this.ha.resolve(req);
      return Response.json(await this.gateway.load(home, q.entities, q.attrs, q.hours, q.points));
    } catch (e) {
      return this.ha.failure(e);
    }
  }
}
