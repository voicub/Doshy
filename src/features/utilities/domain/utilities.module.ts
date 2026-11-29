import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { UtilityShutoffService } from '@/features/utilities/application/utility-shutoff.service';
import { UTILITIES_TYPES } from './utilities.types';
import type { IUtilityShutoffService } from './utility-shutoff.service.interface';

export const UtilitiesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IUtilityShutoffService>(UTILITIES_TYPES.ShutoffService).to(UtilityShutoffService);
});
registerModule(UtilitiesModule);
