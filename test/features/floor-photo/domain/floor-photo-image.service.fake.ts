import type { Kept, Picture } from '@/features/floor-photo/domain/floor-photo-image.model';
import type { IFloorPhotoImageService } from '@/features/floor-photo/domain/floor-photo-image.service.interface';
import type { Built, Pixels } from '@/features/floor-photo/domain/floor-photo-pixels.utils';
import { floorPhotoIdOf } from '@/features/floor-photo/domain/floor-photo.model';
import { FakeBase } from '@test/support/fake-base';

/** The browser image work, without a canvas: stored textures are the `textures` map (id to pixels), a missing id is a picture the server no longer has. */
export class FakeFloorPhotoImageService
  extends FakeBase<keyof IFloorPhotoImageService>
  implements IFloorPhotoImageService
{
  readonly textures = new Map<string, Pixels>();
  readonly kept: { built: Built; scaleM: number }[] = [];

  async openPicture(file: File): Promise<Picture> {
    await this.enter('openPicture', [file]);
    return { canvas: {} as HTMLCanvasElement, w: 8, h: 8, free: () => undefined };
  }

  pixelsOf(picture: Picture): Pixels {
    this.record('pixelsOf', [picture]);
    return { data: new Uint8ClampedArray(picture.w * picture.h * 4), w: picture.w, h: picture.h };
  }

  canvasOf(pixels: Pixels): HTMLCanvasElement {
    this.record('canvasOf', [pixels]);
    return {} as HTMLCanvasElement;
  }

  async keepTexture(built: Built, scaleM: number): Promise<Kept> {
    await this.enter('keepTexture', [built, scaleM]);
    this.kept.push({ built, scaleM });
    return {
      ok: true,
      photo: {
        resourceId: floorPhotoIdOf(String(this.kept.length).padStart(24, '0')),
        scaleM,
        rotation: 0,
        avg: built.avg,
      },
    };
  }

  async texturePixels(id: string, size: number): Promise<Pixels | null> {
    await this.enter('texturePixels', [id, size]);
    return this.textures.get(id) ?? null;
  }
}
