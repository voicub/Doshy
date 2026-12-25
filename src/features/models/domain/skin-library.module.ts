import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { SkinLibraryHttpRepository } from '@/features/models/data/skin-library.http.repository';
import type { ISkinLibrary } from './skin-library.service.interface';
import { MODELS_TYPES } from './models.types';

/** The texture library of the inspector's Textures section. Apart from `models.module.ts` so the first page load never carries its upload and listing code: only the inspector imports this. */
export const SkinLibraryModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISkinLibrary>(MODELS_TYPES.SkinLibrary).to(SkinLibraryHttpRepository);
});
registerModule(SkinLibraryModule);
