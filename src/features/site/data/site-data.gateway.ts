import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { OVERPASS_URLS } from '@/features/site/domain/site-data.constants';
import { composeSiteData } from '@/features/site/domain/site-data-compose.utils';
import type { ISiteDataGateway } from '@/features/site/domain/site-data.gateway.interface';
import type { SiteDataEntry } from '@/features/site/domain/site-data.repository.interface';
import type { LatLon } from '@/features/site/domain/geo.utils';
import { ELEVATION_BATCH, TERRAIN_FAILED_NOTE, elevationPoints, elevationUrl, parseElevations, terrainFromElevations, terrainGrid } from '@/features/site/domain/site-elevation.utils';
import { overpassQuery } from '@/features/site/domain/site-osm.utils';
import { USER_AGENT } from '@/features/site/domain/site.constants';
import type { SiteTerrain } from '@/features/site/domain/site.model';

const OVERPASS_TIMEOUT_MS = 60_000;
const ELEVATION_TIMEOUT_MS = 15_000;

const sleep = (ms: number) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

/** Overpass (OpenStreetMap) and Open-Meteo elevation over the global fetch. */
@injectable()
export class SiteDataGateway implements ISiteDataGateway {
  /** Pause before a retry (the free services sometimes answer 429 to a burst); tests set it to 0. */
  retryDelayMs = 1500;
  /** Pause between two elevation batches. */
  batchDelayMs = 150;

  constructor(@inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService) {}

  async build(lat: number, lon: number, radius: number, now: number): Promise<SiteDataEntry> {
    const [osm, ground] = await Promise.all([this.overpass(overpassQuery(lat, lon, radius)), this.ground({ lat, lon }, radius)]);
    return composeSiteData(lat, lon, radius, now, { osm, ground });
  }

  /** The Overpass answer, trying the main server, then the mirror, then the main server once more. Undefined when none of them gave usable JSON. */
  private async overpass(query: string): Promise<unknown> {
    for (const [i, url] of [OVERPASS_URLS[0], OVERPASS_URLS[1], OVERPASS_URLS[0]].entries()) {
      if (i) await sleep(this.retryDelayMs);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'user-agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
          redirect: 'error',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: unknown = await res.json();
        // Overpass answers 200 with a "remark" when it ran out of time or memory halfway: that list is incomplete, so try the next server.
        if (!json || typeof json !== 'object' || !('elements' in json) || !Array.isArray(json.elements)) throw new Error('no elements');
        if ('remark' in json && typeof json.remark === 'string' && /runtime error|timed out|out of memory/i.test(json.remark)) throw new Error('incomplete answer');
        return json;
      } catch (e) {
        this.logger.error(`site data: overpass ${new URL(url).host}:`, errorMessage(e));
      }
    }
    return undefined;
  }

  /** One elevation request, retried once after a pause. */
  private async elevation(url: string): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(ELEVATION_TIMEOUT_MS), redirect: 'error' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (e) {
        this.logger.error('site data: elevation:', errorMessage(e));
        if (attempt) throw e;
        await sleep(this.retryDelayMs);
      }
    }
  }

  /** Absolute elevations of the grid in batches of ELEVATION_BATCH; undefined when the service fails. */
  private async elevations(points: readonly LatLon[]): Promise<number[] | undefined> {
    const out: number[] = [];
    for (let from = 0; from < points.length; from += ELEVATION_BATCH) {
      if (from) await sleep(this.batchDelayMs);
      const part = points.slice(from, from + ELEVATION_BATCH);
      const e = parseElevations(await this.elevation(elevationUrl(part)), part.length);
      if (!e) return undefined;
      out.push(...e);
    }
    return out;
  }

  /** The ground around `center` (metres relative to the ground at the centre, smoothed), or a sentence for the owner when the service cannot be reached. */
  private async ground(center: LatLon, radius: number): Promise<{ terrain?: SiteTerrain; note?: string }> {
    const { n, step } = terrainGrid(radius);
    let raw: number[] | undefined;
    try {
      raw = await this.elevations(elevationPoints(center, n, step));
    } catch {
      raw = undefined;
    }
    return raw ? { terrain: terrainFromElevations(raw, n, step) } : { note: TERRAIN_FAILED_NOTE };
  }
}
