import type { LatLon } from './geo.utils';
import type { SitePhoto } from './site-photo.model';
import type { SiteTree } from './site.model';

/** The satellite photo of the site: fetched from our own tile route and stitched on a canvas, and the trees found in it. */
export interface ISitePhotoClient {
  /** The photo covering `radius` metres around `center`. Rejects with a plain sentence when no tile at all could be loaded. */
  load(center: LatLon, radius: number, signal: AbortSignal): Promise<SitePhoto>;
  /** Trees found in the photo (source "photo"), strongest first. */
  detectTrees(photo: SitePhoto): Promise<SiteTree[]>;
}
