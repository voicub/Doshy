import { injectable } from 'inversify';
import { fetchResourceFile, fetchResources, putResource } from '@/core/services/db/db-resources.utils';
import type { IFloorPhotoTexturesRepository } from '@/features/floor-photo/domain/floor-photo-textures.repository.interface';

/** The stored floor textures through /api/db/resources (kind "floor-photo"). */
@injectable()
export class FloorPhotoTexturesHttpRepository implements IFloorPhotoTexturesRepository {
  async put(texture: { id: string; mime: string; meta: object }, body: BodyInit): Promise<void> {
    await putResource({ id: texture.id, kind: 'floor-photo', mime: texture.mime, name: 'Floor photo', meta: texture.meta }, body);
  }

  getFile(id: string): Promise<{ mime: string; buf: ArrayBuffer } | null> {
    return fetchResourceFile(id);
  }

  async listIds(): Promise<string[]> {
    return (await fetchResources('floor-photo')).resources.map((r) => r.id);
  }
}
