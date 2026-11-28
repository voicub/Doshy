import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type {
  AreasPayload,
  IHaAreasGateway,
} from '@/features/devices/domain/ha-areas.gateway.interface';
import type { IHaAreasUseCase } from '@/features/devices/domain/ha-areas.usecase.interface';

@injectable()
export class HaAreasUseCase implements IHaAreasUseCase {
  constructor(
    @inject(DEVICES_TYPES.AreasGateway) private readonly gateway: IHaAreasGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async areas(req: Request): Promise<AreasPayload> {
    return this.gateway.read(this.ha.resolve(req));
  }
}
