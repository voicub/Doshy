import type { SiteData } from './site.model';

/** The browser's port to GET /api/site/data. Rejects with an Error whose message is the sentence to show, or the fetch's own TimeoutError / TypeError. */
export interface ISiteDataClient {
  /** The OpenStreetMap buildings and ground height around the point. `fresh` skips the server's cache. */
  load(
    lat: number,
    lon: number,
    radius: number,
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<SiteData>;
}
