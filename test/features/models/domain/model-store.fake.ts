import { FakeBase } from '@test/support/fake-base';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { StoredModel } from '@/features/models/domain/model-template.model';

/** In-memory model files: what is put can be got until it is deleted. */
export class FakeModelStore extends FakeBase<keyof IModelStore> implements IModelStore {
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

  async retryPending(): Promise<void> {
    await this.enter('retryPending', []);
  }

  async syncModels(ids: string[]): Promise<void> {
    await this.enter('syncModels', [ids]);
  }
}
