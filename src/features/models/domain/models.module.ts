import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/guests/domain/guests.module';
import type { IPendingUploads } from '@/core/services/db/pending-uploads.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { ModelStoreService } from '@/features/models/application/model-store.service';
import { ModelTemplatesService } from '@/features/models/application/model-templates.service';
import { ModelCacheIndexedDbRepository } from '@/features/models/data/model-cache.indexeddb.repository';
import { ModelPendingLocalStorageRepository } from '@/features/models/data/model-pending.local-storage.repository';
import { ModelServerHttpRepository } from '@/features/models/data/model-server.http.repository';
import type { IModelCache } from './model-cache.repository.interface';
import type { IModelPendingQueue } from './model-pending.repository.interface';
import type { IModelServerClient } from './model-server.http.repository.interface';
import type { IModelStore } from './model-store.service.interface';
import type { IModelTemplates } from './model-templates.service.interface';
import { MODELS_TYPES } from './models.types';

export const ModelsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IModelCache>(MODELS_TYPES.ModelCache).to(ModelCacheIndexedDbRepository);
  options
    .bind<IModelPendingQueue>(MODELS_TYPES.PendingQueue)
    .to(ModelPendingLocalStorageRepository);
  options.bind<IModelServerClient>(MODELS_TYPES.ServerClient).to(ModelServerHttpRepository);
  options.bind<IModelStore>(MODELS_TYPES.ModelStore).to(ModelStoreService);
  options.bind<IModelTemplates>(MODELS_TYPES.ModelTemplates).to(ModelTemplatesService);
  // the plan sync engine sends what was waiting for the server through the model store
  options.bind<IPendingUploads>(DB_TYPES.PendingUploads).toService(MODELS_TYPES.ModelStore);
});
registerModule(ModelsModule);
