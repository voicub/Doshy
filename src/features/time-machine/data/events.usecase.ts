import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IEventsGateway } from '@/features/time-machine/domain/events.gateway.interface';
import type { IEventsUseCase } from '@/features/time-machine/domain/events.usecase.interface';
import { parseEventsQuery } from '@/features/time-machine/domain/time-machine-query.utils';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

@injectable()
export class EventsUseCase implements IEventsUseCase {
  constructor(
    @inject(TIME_MACHINE_TYPES.EventsGateway) private readonly gateway: IEventsGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async logbook(req: Request): Promise<Response> {
    const q = parseEventsQuery(new URL(req.url).searchParams);
    if (!q.ok) return Response.json({ error: q.error }, { status: 400 });
    try {
      const home = this.ha.resolve(req);
      return Response.json(await this.gateway.load(home, q.entities, q.from, q.to));
    } catch (e) {
      return this.ha.failure(e);
    }
  }
}
