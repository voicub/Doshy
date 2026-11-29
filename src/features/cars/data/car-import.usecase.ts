import { inject, injectable } from 'inversify';
import { Vector3 } from 'three';
import { uid as makeId } from '@/core/utils/uid.utils';
import { CURATED_MODELS, applyCurated } from '@/features/cars/domain/car-curated.utils';
import { FinderError } from '@/features/cars/domain/car-import.errors';
import type { ImportStep } from '@/features/cars/domain/car-import.model';
import type { ICarImportUseCase } from '@/features/cars/domain/car-import.usecase.interface';
import { autoCalibration, type CarModelEntry } from '@/features/cars/domain/car-models.utils';
import { DEFAULT_BUDGET, exportGlb, optimiseCar } from '@/features/cars/domain/car-optimise.utils';
import { measureTemplate } from '@/features/cars/domain/car-template.utils';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import { disposeTemplate, parseModel } from '@/features/models/domain/model-load.utils';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/** "Keep every detail": no triangle limit for the near model (hidden parts are still dropped) and pictures up to 4096 px. A big file and a slower scene. */
const FULL_DETAIL = { near: Infinity, maxTexture: 4096 };

@injectable()
export class CarImportUseCase implements ICarImportUseCase {
  constructor(@inject(MODELS_TYPES.ModelStore) private readonly models: IModelStore) {}

  /** A clean .glb from the server -> an optimised .glb in the model store, with a first-guess fitting (turned the right way, standing on the ground). */
  async keepCarModel(
    buf: ArrayBuffer,
    attribution: ModelAttribution,
    step: ImportStep,
    opts: { fullDetail?: boolean } = {},
  ): Promise<{ entry: CarModelEntry; trianglesBefore: number }> {
    step(0.3, 'Reading the model');
    const tpl = await parseModel(buf, 'glb');
    let optimised: ArrayBuffer;
    let report;
    try {
      const curated = CURATED_MODELS[attribution.uid];
      if (curated) applyCurated(tpl.root, curated);
      const budget = {
        ...DEFAULT_BUDGET,
        ...curated?.budget,
        ...(opts.fullDetail ? FULL_DETAIL : {}),
      };
      const r = await optimiseCar(tpl.root, budget, (f, label) => step(0.3 + f * 0.6, label));
      report = r.report;
      step(0.92, 'Packing');
      optimised = await exportGlb(r.root);
      disposeTemplate({ root: r.root, size: new Vector3() });
    } finally {
      disposeTemplate(tpl);
    }
    // read the result back once: it is what will be shown, so it is what gets measured
    const check = await parseModel(optimised, 'glb');
    const measure = measureTemplate(check);
    disposeTemplate(check);
    if (!measure)
      throw new FinderError(
        'invalid_model',
        'This model has no car-like shape in it. Try another one.',
      );
    step(0.96, 'Saving');
    const resource = `carmodel-${attribution.uid.slice(0, 8)}-${makeId().slice(-6)}`;
    await this.models.put(resource, { ext: 'glb', buf: optimised });
    step(1, 'Done');
    const entry: CarModelEntry = {
      resource,
      calib: autoCalibration(measure),
      attribution,
      triangles: report.near,
      bytes: optimised.byteLength,
      addedAt: Date.now(),
    };
    return { entry, trianglesBefore: report.trianglesBefore };
  }
}
