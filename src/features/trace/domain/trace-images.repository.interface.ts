import type { TraceImageFile, TraceImageMeta } from '@/features/trace/domain/trace-import.model';

/** The floor plan pictures kept by the server (resources of kind "image"). */
export interface ITraceImagesRepository {
  /** Stores (or, for the same id, re-stores) a picture. Rejects with the core ApiError / NetError. */
  putImage(
    id: string,
    mime: string,
    name: string,
    meta: TraceImageMeta,
    body: BodyInit,
  ): Promise<void>;
  /** The picture's bytes and type, or null when the server does not have it. */
  getFile(id: string): Promise<TraceImageFile | null>;
  /** Whether the server lists a picture with this id. */
  hasImage(id: string): Promise<boolean>;
}
