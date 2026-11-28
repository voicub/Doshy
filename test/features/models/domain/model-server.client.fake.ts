import type { IModelServerClient } from '@/features/models/domain/model-server.http.repository.interface';
import type { StoredModel } from '@/features/models/domain/model-template.model';
import { FakeBase } from '@test/support/fake-base';

/** The server's model files, in memory. `guest` makes it behave as a shared-link page: models then come from `guestFiles` only. */
export class FakeModelServerClient
  extends FakeBase<keyof IModelServerClient>
  implements IModelServerClient
{
  readonly files = new Map<string, StoredModel>();
  readonly guestFiles = new Map<string, StoredModel>();
  readonly names = new Map<string, string | undefined>();
  guest = false;

  async put(id: string, m: StoredModel, name?: string): Promise<void> {
    await this.enter('put', [id, m, name]);
    this.files.set(id, m);
    this.names.set(id, name);
  }

  async get(id: string): Promise<StoredModel | undefined> {
    await this.enter('get', [id]);
    return this.files.get(id);
  }

  async remove(id: string): Promise<void> {
    await this.enter('remove', [id]);
    this.files.delete(id);
  }

  async listIds(): Promise<string[]> {
    await this.enter('listIds', []);
    return [...this.files.keys()];
  }

  onGuestPage(): boolean {
    this.record('onGuestPage', []);
    return this.guest;
  }

  async getAsGuest(id: string): Promise<StoredModel | undefined> {
    await this.enter('getAsGuest', [id]);
    return this.guestFiles.get(id);
  }
}
