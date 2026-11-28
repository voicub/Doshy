import type { SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { OvertureAnswer } from '@/features/site/domain/site-external.utils';

export interface ISiteOvertureUseCase {
  /**
   * The buildings around `?lat=&lon=&radius=` from Overture's current release, or the refusal with its status and sentence (403 downloads off,
   * 429 too many requests, 400 bad query, 502 Overture cannot be read, 500 anything else). Tiles that failed while others worked are counted in `failed`.
   */
  load(params: URLSearchParams): Promise<SiteAnswer<OvertureAnswer>>;
}
