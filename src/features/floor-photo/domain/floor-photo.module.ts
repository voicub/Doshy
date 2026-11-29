import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { FloorPhotoImageService } from '@/features/floor-photo/data/floor-photo-image.service';
import { FloorPhotoPlanFileUseCase } from '@/features/floor-photo/data/floor-photo-plan-file.usecase';
import { FloorPhotoTexturesHttpRepository } from '@/features/floor-photo/data/floor-photo-textures.http.repository';
import type { IFloorPhotoImageService } from './floor-photo-image.service.interface';
import type { IFloorPhotoPlanFileUseCase } from './floor-photo-plan-file.usecase.interface';
import type { IFloorPhotoTexturesRepository } from './floor-photo-textures.repository.interface';
import { FLOOR_PHOTO_TYPES } from './floor-photo.types';

export const FloorPhotoModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IFloorPhotoTexturesRepository>(FLOOR_PHOTO_TYPES.TexturesRepository)
    .to(FloorPhotoTexturesHttpRepository);
  options.bind<IFloorPhotoImageService>(FLOOR_PHOTO_TYPES.ImageService).to(FloorPhotoImageService);
  options
    .bind<IFloorPhotoPlanFileUseCase>(FLOOR_PHOTO_TYPES.PlanFileUseCase)
    .to(FloorPhotoPlanFileUseCase);
});
registerModule(FloorPhotoModule);
