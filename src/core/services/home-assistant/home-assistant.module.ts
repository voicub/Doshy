import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HA_TYPES } from './ha.types';
import { HomeAssistantService } from './home-assistant.service';
import type { IHomeAssistantService } from './home-assistant.service.interface';

export const HomeAssistantModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHomeAssistantService>(HA_TYPES.HomeAssistantService).to(HomeAssistantService);
});
registerModule(HomeAssistantModule);
