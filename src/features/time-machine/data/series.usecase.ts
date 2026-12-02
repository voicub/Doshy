import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ISeriesGateway } from '@/features/time-machine/domain/series.gateway.interface';
import type { ISeriesUseCase } from '@/features/time-machine/domain/series.usecase.interface';
import { parseSeriesQuery } from '@/features/time-machine/domain/time-machine-query.utils';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

@injectable()
export class SeriesUseCase implements ISeriesUseCase {
  constructor(
    @inject(TIME_MACHINE_TYPES.SeriesGateway) private readonly gateway: ISeriesGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async series(req: Request): Promise<Response> {
    const q = parseSeriesQuery(new URL(req.url).searchParams);
    if (!q.ok) return Response.json({ error: q.error }, { status: 400 });
    try {
      const home = this.ha.resolve(req);
      return Response.json(await this.gateway.load(home, q.entities, q.from, q.to, q.points));
    } catch (e) {
      return this.ha.failure(e);
    }
  }
}
