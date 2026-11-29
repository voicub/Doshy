import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { EnergyPrefsGateway } from '@/features/energy/data/energy-prefs.gateway';
import { EnergyPrefsUseCase } from '@/features/energy/data/energy-prefs.usecase';
import type { IEnergyPrefsGateway } from './energy-prefs.gateway.interface';
import type { IEnergyPrefsUseCase } from './energy-prefs.usecase.interface';
import { ENERGY_TYPES } from './energy.types';

export const EnergyServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IEnergyPrefsGateway>(ENERGY_TYPES.PrefsGateway).to(EnergyPrefsGateway);
  options.bind<IEnergyPrefsUseCase>(ENERGY_TYPES.PrefsUseCase).to(EnergyPrefsUseCase);
});
registerModule(EnergyServerModule);
