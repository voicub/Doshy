import { FakeBase } from '@test/support/fake-base';
import type { ImportStep } from '@/features/cars/domain/car-import.model';
import type { ICarImportUseCase } from '@/features/cars/domain/car-import.usecase.interface';
import type { CarModelEntry } from '@/features/cars/domain/car-models.utils';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import { makeCarModelEntry } from './car-model.fixture';

/** Prepares nothing: every model "becomes" an entry named after its credits, reporting the two ends of the progress. */
export class FakeCarImportUseCase
  extends FakeBase<keyof ICarImportUseCase>
  implements ICarImportUseCase
{
  async keepCarModel(
    buf: ArrayBuffer,
    attribution: ModelAttribution,
    step: ImportStep,
  ): Promise<{ entry: CarModelEntry; trianglesBefore: number }> {
    await this.enter('keepCarModel', [buf, attribution]);
    step(0.5, 'Halfway');
    step(1, 'Done');
    return {
      entry: makeCarModelEntry({
        resource: `carmodel-${attribution.uid.slice(0, 8)}-fake01`,
        attribution,
      }),
      trianglesBefore: 100000,
    };
  }
}
