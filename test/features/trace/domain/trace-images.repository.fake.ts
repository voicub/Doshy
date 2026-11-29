import type { ITraceImagesRepository } from '@/features/trace/domain/trace-images.repository.interface';
import type { TraceImageFile, TraceImageMeta } from '@/features/trace/domain/trace-import.model';
import { FakeBase } from '@test/support/fake-base';

export type StoredImage = { mime: string; name: string; meta: TraceImageMeta; buf: ArrayBuffer };

const bytesOf = async (body: BodyInit): Promise<ArrayBuffer> =>
  body instanceof ArrayBuffer ? body : new Response(body).arrayBuffer();

/** The server's floor plan pictures, in memory. */
export class FakeTraceImagesRepository
  extends FakeBase<keyof ITraceImagesRepository>
  implements ITraceImagesRepository
{
  readonly images = new Map<string, StoredImage>();

  /** Puts a picture there as if it had been uploaded earlier. */
  seed(id: string, mime: string, bytes: number[] = [1, 2, 3]): this {
    this.images.set(id, {
      mime,
      name: id,
      meta: { use: 'trace', w: 1, h: 1 },
      buf: new Uint8Array(bytes).buffer,
    });
    return this;
  }

  async putImage(
    id: string,
    mime: string,
    name: string,
    meta: TraceImageMeta,
    body: BodyInit,
  ): Promise<void> {
    await this.enter('putImage', [id, mime, name, meta, body]);
    this.images.set(id, { mime, name, meta, buf: await bytesOf(body) });
  }

  async getFile(id: string): Promise<TraceImageFile | null> {
    await this.enter('getFile', [id]);
    const image = this.images.get(id);
    return image ? { mime: image.mime, buf: image.buf } : null;
  }

  async hasImage(id: string): Promise<boolean> {
    await this.enter('hasImage', [id]);
    return this.images.has(id);
  }
}
