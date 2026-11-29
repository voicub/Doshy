import type { SiteAnswer } from './site-answer.model';
import type { SiteData } from './site.model';

export interface ISiteDataUseCase {
  /**
   * The site's data from the cache when fresh enough, else fetched (at most 4 times a minute for the whole server; callers asking for the same place share one fetch).
   * `explicit` is true when the dashboard itself asks (same origin): only then does `fresh=1` skip the cache.
   */
  load(params: URLSearchParams, explicit: boolean): Promise<SiteAnswer<SiteData>>;
}
