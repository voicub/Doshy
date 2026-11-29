import 'reflect-metadata';
import { Container } from 'inversify';
import { describe, expect, it } from 'vitest';
import { CarImportHttpRepository } from '@/features/cars/data/car-import.http.repository';
import { CarImportUseCase } from '@/features/cars/data/car-import.usecase';
import { CarsModule } from '@/features/cars/domain/cars.module';
import { CARS_TYPES } from '@/features/cars/domain/cars.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';

describe('CarsModule', () => {
  it('binds the import client and the import use case, which gets the model store injected', () => {
    const c = new Container({ defaultScope: 'Singleton' });
    c.bind(MODELS_TYPES.ModelStore).toConstantValue(new FakeModelStore());
    c.load(CarsModule);

    expect(c.get(CARS_TYPES.ImportClient)).toBeInstanceOf(CarImportHttpRepository);
    expect(c.get(CARS_TYPES.ImportUseCase)).toBeInstanceOf(CarImportUseCase);
  });
});
