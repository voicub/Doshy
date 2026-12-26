import type { IModelCache } from '@/features/models/domain/model-cache.repository.interface';
import type { StoredModel } from '@/features/models/domain/model-template.model';
import { FakeBase } from '@test/support/fake-base';

/** This browser's copy of the models, in memory. */
export class FakeModelCache extends FakeBase<keyof IModelCache> implements IModelCache {
  readonly files = new Map<string, StoredModel>();

  async put(id: string, m: StoredModel): Promise<void> {
    await this.enter('put', [id, m]);
    this.files.set(id, m);
  }

  async get(id: string): Promise<StoredModel | undefined> {
    await this.enter('get', [id]);
    return this.files.get(id);
  }

  async has(id: string): Promise<boolean> {
    await this.enter('has', [id]);
    return this.files.has(id);
  }

  async delete(id: string): Promise<void> {
    await this.enter('delete', [id]);
    this.files.delete(id);
  }
}
