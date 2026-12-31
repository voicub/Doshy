import { getInjection } from '@/core/di/container';
import { useQuality } from '@/core/lib/quality.store';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useCarModels } from '@/features/cars/application/car-model.store';
import '@/features/models/domain/models.module';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import {
  gateKeysOf,
  itemsInView,
  maxWaitMs,
  modelIdOfKind,
  skinGateKey,
} from '@/features/models/domain/scene-ready.utils';
import {
  modelJob,
  startSceneGate,
  type GateJob,
} from '@/features/models/application/scene-ready.runtime';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import { useStore } from '@/features/plans/application/plans.store';
import {
  acquireSkin,
  skinPlan,
  type SkinPlan,
} from '@/features/scene3d/application/skin-textures.runtime';
import { warmScene, warmTemplate } from './scene-warm.runtime';

/** A skin picture the plan lays over a model: loaded (decoded and shrunk to the tier's size) by the shared skin registry, held until the splash has left. */
function skinJob(tex: string, plan: SkinPlan): GateJob {
  let give: (() => void) | null = null;
  let released = false;
  return {
    key: skinGateKey(tex),
    load: () => {
      const { promise, resolve } = Promise.withResolvers<'loaded' | 'failed'>();
      if (released) resolve('failed');
      else
        give = acquireSkin(
          tex,
          plan,
          () => resolve('loaded'),
          () => resolve('failed'),
        );
      return promise;
    },
    release: () => {
      released = true;
      give?.();
      give = null;
    },
  };
}

let release: (() => void) | null = null;

/**
 * Works out what the loaded plan draws (the imported models and skin pictures of the pieces in view, see `itemsInView`), and starts fetching, parsing and warming them
 * at once, `PREFETCH_CAP` at a time, so the splash can wait for exactly those. Call it once the plan, the user's own pieces and the car models are loaded (`useSceneHold`).
 * A page start is one pass: once the gate has begun (or the splash gave up), a call does nothing. The wait starts at the first-load limit; when it turns out that this browser keeps every model, it is cut to the
 * cached limit (the check is a key lookup that runs beside the loads, never in front of them).
 */
export function startPlanGate(embed: boolean): void {
  if (useSceneReady.getState().phase !== 'idle') return; // one pass per page start, or the start wait ran out already: the splash is gone and the pieces load their own files
  const carModels = useCarModels.getState().models;
  const keys = gateKeysOf(itemsInView(useStore.getState()), (kind) =>
    modelIdOfKind(kind, CATALOG, carModels),
  );
  const templates = getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);
  const skins = skinPlan(useQuality.getState().tier);
  release = startSceneGate(
    [
      ...keys.models.map((id) => modelJob(id, templates, warmTemplate)),
      ...keys.skins.map((tex) => skinJob(tex, skins)),
    ],
    maxWaitMs(embed, false),
    warmScene,
  );
  if (!keys.models.length) return;
  const store = getInjection<IModelStore>(MODELS_TYPES.ModelStore);
  void Promise.all(keys.models.map((id) => store.has(id))).then((have) => {
    if (have.every(Boolean)) useSceneReady.getState().shorten(maxWaitMs(embed, true));
  });
}

/** The splash has left: the placed pieces hold their own models now, so the gate's holds go (a model nobody shows is freed a moment later, as always). */
export function releaseGate(): void {
  release?.();
  release = null;
}
