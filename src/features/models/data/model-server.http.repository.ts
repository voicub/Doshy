import { inject, injectable } from 'inversify';
import {
  deleteResource,
  fetchResourceFile,
  fetchResources,
  putResource,
} from '@/core/services/db/db-resources.utils';
import type { IGuestApiClient } from '@/features/guests/domain/guest-api.http.repository.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';
import { guestTokenOf, onGuestPage } from '@/core/lib/guest-mode.utils';
import { appPathname } from '@/core/utils/base-path.utils';
import type { IModelServerClient } from '@/features/models/domain/model-server.http.repository.interface';
import type { ModelExt, StoredModel } from '@/features/models/domain/model-template.model';

const MIME: Record<ModelExt, string> = { glb: 'model/gltf-binary', gltf: 'model/gltf+json' };
const extOf = (mime: string): ModelExt => (mime.startsWith(MIME.gltf) ? 'gltf' : 'glb');

/** The model files on the server, through /api/db/resources (kind "model"). */
@injectable()
export class ModelServerHttpRepository implements IModelServerClient {
  constructor(@inject(GUESTS_TYPES.ApiClient) private readonly guests: IGuestApiClient) {}

  async put(id: string, m: StoredModel, name?: string): Promise<void> {
    await putResource(
      { id, kind: 'model', mime: MIME[m.ext], name: name || id, meta: { ext: m.ext, bytes: m.buf.byteLength } },
      m.buf,
    );
  }

  async get(id: string): Promise<StoredModel | undefined> {
    const file = await fetchResourceFile(id);
    return file ? { ext: extOf(file.mime), buf: file.buf } : undefined;
  }

  remove(id: string): Promise<void> {
    return deleteResource(id);
  }

  async listIds(): Promise<string[]> {
    return (await fetchResources('model')).resources.map((r) => r.id);
  }

  onGuestPage(): boolean {
    return onGuestPage();
  }

  async getAsGuest(id: string): Promise<StoredModel | undefined> {
    const token = guestTokenOf(appPathname()); // a guest reads a model from its link's own route
    return token ? this.guests.fetchModel(token, id) : undefined;
  }
}
