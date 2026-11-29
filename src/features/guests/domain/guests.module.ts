import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { GuestApiHttpRepository } from '@/features/guests/data/guest-api.http.repository';
import { GuestLinksHttpRepository } from '@/features/guests/data/guest-links.http.repository';
import type { IGuestApiClient } from './guest-api.http.repository.interface';
import type { IGuestLinksClient } from './guest-links.http.repository.interface';
import { GUESTS_TYPES } from './guests.types';

export const GuestsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IGuestApiClient>(GUESTS_TYPES.ApiClient).to(GuestApiHttpRepository);
  options.bind<IGuestLinksClient>(GUESTS_TYPES.LinksClient).to(GuestLinksHttpRepository);
});
registerModule(GuestsModule);
