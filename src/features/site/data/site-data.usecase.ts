import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { answerOf, siteFailure, type SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { ISiteDataGateway } from '@/features/site/domain/site-data.gateway.interface';
import type { ISiteDataCache } from '@/features/site/domain/site-data.repository.interface';
import type { ISiteDataUseCase } from '@/features/site/domain/site-data.usecase.interface';
import { parseSiteQuery, siteKey } from '@/features/site/domain/site-query.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import type { SiteData } from '@/features/site/domain/site.model';
import { SITE_TYPES } from '@/features/site/domain/site.types';

@injectable()
export class SiteDataUseCase implements ISiteDataUseCase {
  /** At most this many requests that reach the third parties per minute, for the whole server. Cached answers are free. */
  private readonly upstreamLimit = windowLimiter(4, 60_000);
  private readonly inFlight = new Map<string, Promise<SiteData>>();

  constructor(
    @inject(SITE_TYPES.DataCache) private readonly cache: ISiteDataCache,
    @inject(SITE_TYPES.DataGateway) private readonly gateway: ISiteDataGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async load(params: URLSearchParams, explicit: boolean): Promise<SiteAnswer<SiteData>> {
    const q = parseSiteQuery(params);
    if (typeof q === 'string') return siteFailure(400, q);
    return answerOf(() => this.data(q.lat, q.lon, q.radius, q.fresh && explicit), 'Something went wrong while loading the surroundings.', (e) => this.logger.error('site data:', e));
  }

  private async data(lat: number, lon: number, radius: number, fresh: boolean): Promise<SiteData> {
    const place = siteKey({ lat, lon, radius });
    const now = Date.now();
    if (!fresh) {
      const hit = await this.cache.read(place.key, now);
      if (hit) return hit;
    }
    const running = this.inFlight.get(place.key);
    if (running) return running;
    if (!this.upstreamLimit(now)) throw new SiteError(429, 'The map services are being asked too often. Try again in a minute.');
    const job = this.gateway
      .build(place.lat, place.lon, place.radius, now)
      .then(async (entry) => {
        await this.cache.write(place.key, entry).catch((e: Error) => this.logger.error('site data: cache write:', e.message));
        return entry.data;
      })
      .finally(() => this.inFlight.delete(place.key));
    this.inFlight.set(place.key, job);
    return job;
  }
}
