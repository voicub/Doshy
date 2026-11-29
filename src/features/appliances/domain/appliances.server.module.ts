import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/plans/domain/plans.server.module';
import { CurtainAutomationService } from '@/features/appliances/data/curtain-automation.service';
import { CurtainAutomationSqliteRepository } from '@/features/appliances/data/curtain-automation.sqlite.repository';
import { CurtainAutomationUseCase } from '@/features/appliances/data/curtain-automation.usecase';
import { CurtainHomeGateway } from '@/features/appliances/data/curtain-home.gateway';
import { APPLIANCES_TYPES } from './appliances.types';
import type { ICurtainHomeGateway } from './curtain-automation.gateway.interface';
import type { ICurtainAutomationRepository } from './curtain-automation.repository.interface';
import type { ICurtainAutomationService } from './curtain-automation.service.interface';
import type { ICurtainAutomationUseCase } from './curtain-automation.usecase.interface';

export const AppliancesServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<ICurtainAutomationRepository>(APPLIANCES_TYPES.CurtainAutomationRepository)
    .to(CurtainAutomationSqliteRepository);
  options.bind<ICurtainHomeGateway>(APPLIANCES_TYPES.CurtainHomeGateway).to(CurtainHomeGateway);
  // the loop is started by instrumentation.ts: one instance, resolved from the container
  options
    .bind<ICurtainAutomationService>(APPLIANCES_TYPES.CurtainAutomationService)
    .to(CurtainAutomationService);
  options
    .bind<ICurtainAutomationUseCase>(APPLIANCES_TYPES.CurtainAutomationUseCase)
    .to(CurtainAutomationUseCase);
});
registerModule(AppliancesServerModule);
