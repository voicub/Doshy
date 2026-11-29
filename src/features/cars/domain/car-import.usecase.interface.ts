import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import type { CarModelEntry } from './car-models.utils';
import type { ImportStep } from './car-import.model';

/** "Use this model": a clean .glb from the server becomes an optimised one kept in the model store, ready to be fitted. Nothing is assigned to a car here. */
export interface ICarImportUseCase {
  /** Reads, optimises, measures and keeps the model, with a first-guess fitting (turned the right way, standing on the ground). Throws a `FinderError` when it has no car-like shape. */
  keepCarModel(
    buf: ArrayBuffer,
    attribution: ModelAttribution,
    step: ImportStep,
    opts?: { fullDetail?: boolean },
  ): Promise<{ entry: CarModelEntry; trianglesBefore: number }>;
}
