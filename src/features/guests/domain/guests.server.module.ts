import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/plans/domain/plans.server.module';
import '@/features/models/domain/models.server.module';
import '@/features/devices/domain/devices.server.module';
import { GuestAccessUseCase } from '@/features/guests/data/guest-access.usecase';
import { GuestHttpService } from '@/features/guests/data/guest-http.service';
import { GuestLimitsService } from '@/features/guests/data/guest-limits.service';
import { GuestLinksSqliteRepository } from '@/features/guests/data/guest-links.sqlite.repository';
import { GuestLinksUseCase } from '@/features/guests/data/guest-links.usecase';
import { GuestSecretsService } from '@/features/guests/data/guest-secrets.service';
import { GuestSharedPlanSqliteRepository } from '@/features/guests/data/guest-shared-plan.sqlite.repository';
import { GuestStatesGateway } from '@/features/guests/data/guest-states.gateway';
import type { IGuestAccessUseCase } from './guest-access.usecase.interface';
import type { IGuestHttpService } from './guest-http.service.interface';
import type { IGuestLimitsService } from './guest-limits.service.interface';
import type { IGuestLinksRepository } from './guest-links.repository.interface';
import type { IGuestLinksUseCase } from './guest-links.usecase.interface';
import type { IGuestSecretsService } from './guest-secrets.service.interface';
import type { IGuestSharedPlanRepository } from './guest-shared-plan.repository.interface';
import type { IGuestStatesGateway } from './guest-states.gateway.interface';
import { GUESTS_TYPES } from './guests.types';

export const GuestsServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IGuestLinksRepository>(GUESTS_TYPES.LinksRepository).to(GuestLinksSqliteRepository);
  options
    .bind<IGuestSharedPlanRepository>(GUESTS_TYPES.SharedPlanRepository)
    .to(GuestSharedPlanSqliteRepository);
  options.bind<IGuestSecretsService>(GUESTS_TYPES.SecretsService).to(GuestSecretsService);
  options.bind<IGuestLimitsService>(GUESTS_TYPES.LimitsService).to(GuestLimitsService);
  options.bind<IGuestStatesGateway>(GUESTS_TYPES.StatesGateway).to(GuestStatesGateway);
  options.bind<IGuestHttpService>(GUESTS_TYPES.HttpService).to(GuestHttpService);
  options.bind<IGuestLinksUseCase>(GUESTS_TYPES.LinksUseCase).to(GuestLinksUseCase);
  options.bind<IGuestAccessUseCase>(GUESTS_TYPES.AccessUseCase).to(GuestAccessUseCase);
});
registerModule(GuestsServerModule);
