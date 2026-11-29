import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IReplayHistoryGateway } from '@/features/replay/domain/replay-history.gateway.interface';
import type { IReplayHistoryUseCase } from '@/features/replay/domain/replay-history.usecase.interface';
import { parseReplayQuery } from '@/features/replay/domain/replay-history.utils';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';

@injectable()
export class ReplayHistoryUseCase implements IReplayHistoryUseCase {
  constructor(
    @inject(REPLAY_TYPES.HistoryGateway) private readonly gateway: IReplayHistoryGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async replay(req: Request): Promise<Response> {
    const q = parseReplayQuery(new URL(req.url).searchParams);
    if (!q.ok) return Response.json({ error: q.error }, { status: 400 });
    try {
      const home = this.ha.resolve(req);
      return Response.json(await this.gateway.load(home, q.entities, q.hours));
    } catch (e) {
      return this.ha.failure(e);
    }
  }
}
