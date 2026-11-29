import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';
import type { ICurtainHomeGateway } from '@/features/appliances/domain/curtain-automation.gateway.interface';
import {
  lastActionsOf,
  type CurtainAutomationStatus,
} from '@/features/appliances/domain/curtain-automation.model';
import type { ICurtainAutomationRepository } from '@/features/appliances/domain/curtain-automation.repository.interface';
import type { ICurtainAutomationService } from '@/features/appliances/domain/curtain-automation.service.interface';
import type { ICurtainAutomationUseCase } from '@/features/appliances/domain/curtain-automation.usecase.interface';
import { automationOff } from '@/features/appliances/domain/curtain-automation.utils';

@injectable()
export class CurtainAutomationUseCase implements ICurtainAutomationUseCase {
  constructor(
    @inject(APPLIANCES_TYPES.CurtainAutomationRepository) private readonly memory: ICurtainAutomationRepository,
    @inject(APPLIANCES_TYPES.CurtainAutomationService) private readonly loop: ICurtainAutomationService,
    @inject(APPLIANCES_TYPES.CurtainHomeGateway) private readonly homes: ICurtainHomeGateway,
  ) {}

  status(scope: DbScope): CurtainAutomationStatus {
    return {
      items: lastActionsOf(this.memory.load(scope)),
      running: this.loop.isRunning(),
      off: automationOff(),
      haConfigured: this.homes.hasMainHome(),
    };
  }
}
