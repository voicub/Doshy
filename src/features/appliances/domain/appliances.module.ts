import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { CurtainAutomationHttpRepository } from '@/features/appliances/data/curtain-automation.http.repository';
import { APPLIANCES_TYPES } from './appliances.types';
import type { ICurtainAutomationClient } from './curtain-automation.http.repository.interface';

export const AppliancesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<ICurtainAutomationClient>(APPLIANCES_TYPES.CurtainAutomationClient)
    .to(CurtainAutomationHttpRepository);
});
registerModule(AppliancesModule);
