import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { MobileConfigurator } from '@/features/mobile/application/mobile-configurator.service';
import { MobileDashboardsHttpRepository } from '@/features/mobile/data/mobile-dashboards.http.repository';
import type { IMobileConfigurator } from './mobile-configurator.service.interface';
import type { IMobileDashboardsClient } from './mobile-dashboards.http.repository.interface';
import { MOBILE_TYPES } from './mobile.types';

export const MobileModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient)
    .to(MobileDashboardsHttpRepository);
  options.bind<IMobileConfigurator>(MOBILE_TYPES.Configurator).to(MobileConfigurator);
});
registerModule(MobileModule);
