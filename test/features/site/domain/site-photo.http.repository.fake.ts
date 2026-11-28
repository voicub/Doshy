import { FakeBase } from '@test/support/fake-base';
import type { LatLon } from '@/features/site/domain/geo.utils';
import type { ISitePhotoClient } from '@/features/site/domain/site-photo.http.repository.interface';
import type { SitePhoto } from '@/features/site/domain/site-photo.model';
import type { SiteTree } from '@/features/site/domain/site.model';

/** A photo with no real canvas (the stores only pass it along) and the trees "found" in it. */
export class FakeSitePhotoClient
  extends FakeBase<keyof ISitePhotoClient>
  implements ISitePhotoClient
{
  found: SiteTree[] = [];
  credit = 'Imagery: Test provider';

  async load(center: LatLon, radius: number, signal: AbortSignal): Promise<SitePhoto> {
    await this.enter('load', [center, radius, signal]);
    signal.throwIfAborted();
    return {
      canvas: {} as HTMLCanvasElement,
      bounds: { x0: -radius, y0: -radius, x1: radius, y1: radius },
      zoom: 17,
      metresPerPixel: 1,
      failed: 0,
      credit: this.credit,
    };
  }

  async detectTrees(photo: SitePhoto): Promise<SiteTree[]> {
    await this.enter('detectTrees', [photo]);
    return this.found;
  }
}
