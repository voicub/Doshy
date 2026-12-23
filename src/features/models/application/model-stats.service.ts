import { inject, injectable } from 'inversify';
import { glbStats } from '@/features/models/domain/glb-stats.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';
import type { IModelStats } from '@/features/models/domain/model-stats.service.interface';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/** Reads each stored model's header once per page (a stored file never changes) and remembers the answer. A file this device does not have is not remembered: it may arrive later. */
@injectable()
export class ModelStatsService implements IModelStats {
  private readonly known = new Map<string, ModelStats | null>();

  constructor(@inject(MODELS_TYPES.ModelStore) private readonly models: IModelStore) {}

  async stats(id: string): Promise<ModelStats | null> {
    const hit = this.known.get(id);
    if (hit !== undefined) return hit;
    const stored = await this.models.get(id).catch(() => undefined);
    if (!stored) return null;
    const stats = glbStats(stored.buf);
    this.known.set(id, stats);
    return stats;
  }

  forget(id: string): void {
    this.known.delete(id);
  }
}
