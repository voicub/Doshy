import { injectable } from 'inversify';
import {
  fetchResourceFile,
  fetchResources,
  putResource,
} from '@/core/services/db/db-resources.utils';
import type { ITraceImagesRepository } from '@/features/trace/domain/trace-images.repository.interface';
import type { TraceImageFile, TraceImageMeta } from '@/features/trace/domain/trace-import.model';

/** The floor plan pictures on the server, through /api/db/resources (kind "image"). */
@injectable()
export class TraceImagesHttpRepository implements ITraceImagesRepository {
  async putImage(
    id: string,
    mime: string,
    name: string,
    meta: TraceImageMeta,
    body: BodyInit,
  ): Promise<void> {
    await putResource({ id, kind: 'image', mime, name, meta }, body);
  }

  getFile(id: string): Promise<TraceImageFile | null> {
    return fetchResourceFile(id);
  }

  async hasImage(id: string): Promise<boolean> {
    return (await fetchResources('image')).resources.some((r) => r.id === id);
  }
}
