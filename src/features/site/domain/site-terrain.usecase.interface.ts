import type { SiteAnswer } from './site-answer.model';
import type { TerrainAnswer } from './site-external.utils';

export interface ISiteTerrainUseCase {
  /** The ground around a point from the dataset's tiles (`lat, lon, radius, n` in `params`), or the status and sentence to answer with. */
  load(params: URLSearchParams): Promise<SiteAnswer<TerrainAnswer>>;
}
