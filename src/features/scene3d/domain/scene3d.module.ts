import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/guests/domain/guests.module';
import { MaterialFileHttpRepository } from '@/features/scene3d/data/material-file.http.repository';
import type { IMaterialFileRepository } from './material-file.repository.interface';
import { SCENE3D_TYPES } from './scene3d.types';

export const Scene3dModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IMaterialFileRepository>(SCENE3D_TYPES.MaterialFileRepository)
    .to(MaterialFileHttpRepository);
});
registerModule(Scene3dModule);
