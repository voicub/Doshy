import type { IFloorPhotoTexturesRepository } from '@/features/floor-photo/domain/floor-photo-textures.repository.interface';
import { FakeBase } from '@test/support/fake-base';

const bytesOf = async (body: BodyInit): Promise<ArrayBuffer> => {
  if (body instanceof ArrayBuffer) return body.slice(0);
  if (ArrayBuffer.isView(body))
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength).slice().buffer;
  if (body instanceof Blob) return body.arrayBuffer();
  throw new Error('unsupported body');
};

/** The stored floor textures, in memory, in the order they were stored. */
export class FakeFloorPhotoTexturesRepository
  extends FakeBase<keyof IFloorPhotoTexturesRepository>
  implements IFloorPhotoTexturesRepository
{
  readonly files = new Map<string, { mime: string; buf: ArrayBuffer; meta: object }>();

  async put(texture: { id: string; mime: string; meta: object }, body: BodyInit): Promise<void> {
    await this.enter('put', [texture, body]);
    this.files.set(texture.id, {
      mime: texture.mime,
      buf: await bytesOf(body),
      meta: texture.meta,
    });
  }

  async getFile(id: string): Promise<{ mime: string; buf: ArrayBuffer } | null> {
    await this.enter('getFile', [id]);
    const file = this.files.get(id);
    return file ? { mime: file.mime, buf: file.buf } : null;
  }

  async listIds(): Promise<string[]> {
    await this.enter('listIds', []);
    return [...this.files.keys()];
  }
}
