import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeScope } from '@/core/services/home-assistant/home-scope.service.interface';
import { HomeScopeService } from '@/features/homes/application/home-scope.service';
import { HomesHttpRepository } from '@/features/homes/data/homes.http.repository';
import type { IHomesClient } from './homes.http.repository.interface';
import { HOMES_TYPES } from './homes.types';

export const HomesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHomesClient>(HOMES_TYPES.HomesClient).to(HomesHttpRepository);
  // core defines the port (IHomeScope, used by haFetch); this adapter follows the plan on screen
  options.bind<IHomeScope>(HA_TYPES.HomeScope).to(HomeScopeService);
});
