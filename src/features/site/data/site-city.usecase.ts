// Use case of GET /api/site/city: the city model of a point, from the disk cache when fresh enough, else built by Vectiler (several callers asking for the same
// tiles share one run, runs go one at a time, at most 6 a minute). Never the child's own text or the API key in an answer or a log.
import { inject, injectable } from 'inversify';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { errorMessage } from '@/core/utils/guards.utils';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { answerOf, siteFailure, type SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { ISiteCityGateway } from '@/features/site/domain/site-city.gateway.interface';
import type { CityModel } from '@/features/site/domain/site-city.model';
import type { ISiteCityCache } from '@/features/site/domain/site-city.repository.interface';
import type { ISiteCityUseCase } from '@/features/site/domain/site-city.usecase.interface';
import {
  CITY_FAILURES,
  cityError,
  cityKey,
  cityMeta,
  cityTileRange,
  isNextzenKey,
  parseCityQuery,
  redact,
  type CityQuery,
} from '@/features/site/domain/site-city.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import { SITE_TYPES } from '@/features/site/domain/site.types';

const FALLBACK = 'Something went wrong while building the city model.';

@injectable()
export class SiteCityUseCase implements ISiteCityUseCase {
  /** At most this many Vectiler runs that reach Nextzen per minute, for the whole server. Cached answers are free. */
  private readonly upstreamLimit = windowLimiter(6, 60_000);
  private readonly inFlight = ttlCache<CityModel>(0, 64);
  // ponytail: one run at a time for the whole server (Vectiler is CPU and memory heavy, Nextzen is rate limited); a pool if one run ever stops being enough.
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    @inject(SITE_TYPES.CityCache) private readonly cache: ISiteCityCache,
    @inject(SITE_TYPES.CityGateway) private readonly gateway: ISiteCityGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async load(params: URLSearchParams, explicit: boolean): Promise<SiteAnswer<CityModel>> {
    const q = parseCityQuery(params);
    if (typeof q === 'string') return siteFailure(400, q);
    return answerOf(
      () => this.model({ ...q, fresh: q.fresh && explicit }),
      FALLBACK,
      (e) => this.logger.error('site city:', e),
    );
  }

  private async model(q: CityQuery): Promise<CityModel> {
    const range = cityTileRange(q.lat, q.lon, q.tiles);
    const meta = cityMeta(range, q);
    const key = cityKey(range, q);
    const load = async (): Promise<CityModel> => {
      if (!q.fresh) {
        const hit = await this.cache.read(key, Date.now());
        if (hit) return { gz: hit, meta };
      }
      const apiKey = process.env.NEXTZEN_API_KEY?.trim() ?? '';
      if (!isNextzenKey(apiKey)) throw cityError(CITY_FAILURES.keyMissing);
      if (!this.upstreamLimit()) throw cityError(CITY_FAILURES.busy);
      try {
        const gz = await this.exclusive(() => this.gateway.run(q, apiKey));
        await this.cache
          .write(key, gz)
          .catch((e: unknown) => this.logger.error('site city: cache write:', errorMessage(e)));
        return { gz, meta };
      } catch (e) {
        if (e instanceof SiteError) throw e;
        this.logger.error('site city:', redact(errorMessage(e), apiKey));
        throw new SiteError(500, FALLBACK);
      }
    };
    return this.inFlight.get(key, load, { fresh: q.fresh });
  }

  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.chain.then(job);
    this.chain = run.catch(() => {});
    return run;
  }
}
