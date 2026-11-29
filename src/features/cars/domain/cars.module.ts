import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { CarImportHttpRepository } from '@/features/cars/data/car-import.http.repository';
import { CarImportUseCase } from '@/features/cars/data/car-import.usecase';
import type { ICarImportClient } from './car-import.http.repository.interface';
import type { ICarImportUseCase } from './car-import.usecase.interface';
import { CARS_TYPES } from './cars.types';

export const CarsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ICarImportClient>(CARS_TYPES.ImportClient).to(CarImportHttpRepository);
  options.bind<ICarImportUseCase>(CARS_TYPES.ImportUseCase).to(CarImportUseCase);
});
registerModule(CarsModule);
