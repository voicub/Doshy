import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { MaintenanceReminderLocalRepository } from '@/features/maintenance/data/maintenance-reminder.local.repository';
import { MAINTENANCE_TYPES } from './maintenance.types';
import type { IMaintenanceReminderRepository } from './maintenance-reminder.repository.interface';

export const MaintenanceModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IMaintenanceReminderRepository>(MAINTENANCE_TYPES.ReminderRepository)
    .to(MaintenanceReminderLocalRepository);
});
registerModule(MaintenanceModule);
