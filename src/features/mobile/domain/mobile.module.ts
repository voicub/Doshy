import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { MobileDashboardsHttpRepository } from '@/features/mobile/data/mobile-dashboards.http.repository';
import type { IMobileDashboardsClient } from './mobile-dashboards.http.repository.interface';
import { MOBILE_TYPES } from './mobile.types';

export const MobileModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient)
    .to(MobileDashboardsHttpRepository);
});
