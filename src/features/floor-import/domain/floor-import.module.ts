import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { FloorImportService } from '@/features/floor-import/data/floor-import.service';
import type { IFloorImportService } from './floor-import.service.interface';
import { FLOOR_IMPORT_TYPES } from './floor-import.types';

export const FloorImportModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IFloorImportService>(FLOOR_IMPORT_TYPES.Service).to(FloorImportService);
});
registerModule(FloorImportModule);
