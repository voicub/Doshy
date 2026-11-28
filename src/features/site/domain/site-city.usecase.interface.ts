import type { SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { CityModel } from '@/features/site/domain/site-city.model';

export interface ISiteCityUseCase {
  /**
   * The city model for `?lat=&lon=&tiles=&terrain=&roads=[&fresh=1]`: from the cache when fresh enough, else built by Vectiler (callers asking for the same tiles share
   * one run, runs go one at a time, at most 6 a minute). `fresh` skips the cache, but only when `explicit` (the dashboard itself asks). A refusal carries its status
   * and a sentence fit to show, never the child's own text or the key.
   */
  load(params: URLSearchParams, explicit: boolean): Promise<SiteAnswer<CityModel>>;
}
