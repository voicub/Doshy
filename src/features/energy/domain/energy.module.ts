import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { EnergyPrefsHttpRepository } from '@/features/energy/data/energy-prefs.http.repository';
import type { IEnergyPrefsRepository } from './energy-prefs.repository.interface';
import { ENERGY_TYPES } from './energy.types';

export const EnergyModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IEnergyPrefsRepository>(ENERGY_TYPES.PrefsRepository).to(EnergyPrefsHttpRepository);
});
registerModule(EnergyModule);
