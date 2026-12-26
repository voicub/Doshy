import { inject, injectable } from 'inversify';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import type { IPendingUploads } from '@/core/services/db/pending-uploads.service.interface';
import { setPhase } from '@/core/services/sync-status.store';
import type { IModelCache } from '@/features/models/domain/model-cache.repository.interface';
import type { IModelPendingQueue } from '@/features/models/domain/model-pending.repository.interface';
import type { IModelServerClient } from '@/features/models/domain/model-server.http.repository.interface';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { StoredModel } from '@/features/models/domain/model-template.model';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/**
 * Imported 3D model files: the server database keeps them, this browser's IndexedDB is a read-through copy (see `IModelStore`).
 * It is also the plan sync engine's port for the uploads that were waiting for the server (`IPendingUploads`).
 */
@injectable()
export class ModelStoreService implements IModelStore, IPendingUploads {
  constructor(
    @inject(MODELS_TYPES.ModelCache) private readonly cache: IModelCache,
    @inject(MODELS_TYPES.PendingQueue) private readonly pending: IModelPendingQueue,
    @inject(MODELS_TYPES.ServerClient) private readonly server: IModelServerClient,
  ) {}

  async put(id: string, m: StoredModel, name?: string): Promise<void> {
    const cached = await this.cache.put(id, m).then(
      () => true,
      () => false,
    );
    try {
      await this.server.put(id, m, name);
      this.pending.settle(id);
    } catch (e) {
      if (e instanceof NetError) {
        if (!cached)
          throw new Error(
            'The server cannot be reached and this browser cannot keep the model either.',
          );
        this.pending.queue('put', id); // works here now; goes to the server when it is back
        setPhase('offline');
        return;
      }
      await this.cache.delete(id);
      throw new Error(e instanceof ApiError ? e.message : 'The model could not be kept.');
    }
  }

  async get(id: string): Promise<StoredModel | undefined> {
    if (this.server.onGuestPage()) return this.server.getAsGuest(id); // never from or into this browser's saved models
    const hit = await this.cache.get(id);
    if (hit) return hit;
    try {
      const m = await this.server.get(id);
      if (!m) return undefined;
      void this.cache.put(id, m).catch(() => undefined);
      return m;
    } catch {
      return undefined; // server unreachable and not cached here: the piece shows its stand-in box
    }
  }

  async has(id: string): Promise<boolean> {
    return !this.server.onGuestPage() && (await this.cache.has(id));
  }

  async delete(id: string): Promise<void> {
    await this.cache.delete(id);
    try {
      await this.server.remove(id);
      this.pending.settle(id);
    } catch (e) {
      if (!(e instanceof NetError)) throw e;
      this.pending.queue('del', id);
    }
  }

  async retryPending(): Promise<void> {
    for (const id of this.pending.read().put) {
      const m = await this.cache.get(id);
      try {
        if (m) await this.server.put(id, m);
      } catch (e) {
        if (e instanceof NetError) return;
        console.warn(`housey: model ${id} was refused by the server`, e); // stays in this browser only
      }
      this.pending.settle(id);
    }
    for (const id of this.pending.read().del) {
      try {
        await this.server.remove(id);
      } catch (e) {
        if (e instanceof NetError) return;
      }
      this.pending.settle(id);
    }
  }

  async syncModels(ids: string[]): Promise<void> {
    if (!ids.length) return;
    try {
      const have = new Set(await this.server.listIds());
      for (const id of ids) {
        if (have.has(id)) continue;
        const m = await this.cache.get(id);
        if (m)
          await this.server
            .put(id, m)
            .catch((e) =>
              console.warn(`housey: model ${id} could not be moved to the database`, e),
            );
      }
    } catch {
      /* offline: checked again at the next start */
    }
  }
}
