import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ITwinRegistryGateway } from '@/features/twin-sync/domain/twin-registry.gateway.interface';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { ITwinRegistryUseCase } from '@/features/twin-sync/domain/twin-registry.usecase.interface';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';

@injectable()
export class TwinRegistryUseCase implements ITwinRegistryUseCase {
  constructor(
    @inject(TWIN_TYPES.RegistryGateway) private readonly gateway: ITwinRegistryGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async registry(req: Request): Promise<HaRegistry> {
    return this.gateway.read(this.ha.resolve(req));
  }
}
