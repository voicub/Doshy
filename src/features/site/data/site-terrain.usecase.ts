// The ground around a point from AWS Terrain Tiles: the tiles one by one (memory, disk, download), decoded and resampled into the ground grid.
import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { EXTERNAL_OFF_MESSAGE, externalDataEnabled } from '@/core/utils/external-data.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { decodeTerrarium } from '@/features/site/domain/png-terrarium.utils';
import { answerOf, siteFailure, type SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { TerrainAnswer } from '@/features/site/domain/site-external.utils';
import type { ISiteTerrainTileCache } from '@/features/site/domain/site-terrain-tile.repository.interface';
import type { ISiteTerrainTileGateway } from '@/features/site/domain/site-terrain-tile.gateway.interface';
import type { ISiteTerrainUseCase } from '@/features/site/domain/site-terrain.usecase.interface';
import {
  TERRAIN_ATTRIBUTION,
  TERRAIN_TTL_MS,
  parseTerrainQuery,
  sampleTerrainGrid,
  terrainZoom,
  tileKey,
  tilesCovering,
  type TerrainQuery,
  type TerrainTileId,
  type TileHeights,
} from '@/features/site/domain/site-terrain-tiles.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import { SITE_TYPES } from '@/features/site/domain/site.types';

const DECODED_KEEP = 16;

@injectable()
export class SiteTerrainUseCase implements ISiteTerrainUseCase {
  /** A tile on disk younger than this is used as is. */
  ttlMs = TERRAIN_TTL_MS;
  /** At most this many requests of any kind per minute. */
  private readonly anyRequest = windowLimiter(60, 60_000);
  /** At most this many tiles are really downloaded per minute for the whole server (a site is 1 to 9 tiles, a cached tile is free). */
  private readonly upstreamLimit = windowLimiter(90, 60_000);
  private readonly decoded = new Map<string, { at: number; heights: Float32Array }>();
  private readonly inFlight = new Map<string, Promise<Float32Array | undefined>>();

  constructor(
    @inject(SITE_TYPES.TerrainTileCache) private readonly cache: ISiteTerrainTileCache,
    @inject(SITE_TYPES.TerrainTileGateway) private readonly gateway: ISiteTerrainTileGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async load(params: URLSearchParams): Promise<SiteAnswer<TerrainAnswer>> {
    if (!externalDataEnabled()) return siteFailure(403, EXTERNAL_OFF_MESSAGE);
    if (!this.anyRequest()) return siteFailure(429, 'Too many terrain requests at once. Try again in a moment.');
    const q = parseTerrainQuery(params);
    if (typeof q === 'string') return siteFailure(400, q);
    return answerOf(() => this.fromTiles(q), 'Something went wrong while loading the ground height.', (e) => this.logger.error('site terrain:', e));
  }

  /**
   * Throws a `SiteError` with a sentence fit to show when no tile could be had or the ground came out too incomplete to trust (the client then keeps the Open-Meteo ground).
   */
  private async fromTiles(q: TerrainQuery): Promise<TerrainAnswer> {
    const center = { lat: q.lat, lon: q.lon };
    const z = terrainZoom(q.lat, (2 * q.radius) / (q.n - 1));
    const ids = tilesCovering(center, q.radius, z);
    if (!ids) throw new SiteError(400, 'That area needs too many terrain tiles.');
    const got = await Promise.all(ids.map(async (t) => [tileKey(t), await this.tile(t)] as const));
    const tiles: TileHeights = new Map(got.flatMap(([k, v]) => (v ? [[k, v] as const] : [])));
    if (tiles.size === 0) throw new SiteError(502, 'The terrain service did not answer just now. Try again in a minute.');
    const terrain = sampleTerrainGrid(tiles, center, q.radius, q.n, z);
    if (!terrain) throw new SiteError(502, 'The terrain data for this place is incomplete.');
    return { terrain, zoom: z, tiles: tiles.size, attribution: TERRAIN_ATTRIBUTION };
  }

  /** One tile's heights: from memory, else the disk cache (when younger than the TTL), else downloaded; an expired file is the fallback when the download fails. Undefined = no usable tile. */
  private tile(t: TerrainTileId): Promise<Float32Array | undefined> {
    const key = tileKey(t);
    const now = Date.now();
    const kept = this.decoded.get(key);
    if (kept && now - kept.at < this.ttlMs) return Promise.resolve(kept.heights);
    const running = this.inFlight.get(key);
    if (running) return running;
    const job = this.fetchTile(t, key, now).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, job);
    return job;
  }

  private async fetchTile(t: TerrainTileId, key: string, now: number): Promise<Float32Array | undefined> {
    const age = await this.cache.age(t, now);
    let bytes: Uint8Array | null = age < this.ttlMs ? await this.cache.read(t) : null;
    if (bytes && !decodeTerrarium(bytes)) bytes = null; // a damaged cache file is fetched again
    if (!bytes) {
      if (!this.upstreamLimit(now)) throw new SiteError(429, 'The terrain service is being asked too often. Try again in a minute.');
      try {
        bytes = await this.gateway.download(t);
      } catch (e) {
        this.logger.error('site terrain tile:', errorMessage(e));
      }
      if (bytes) await this.cache.write(t, bytes).catch((e: unknown) => this.logger.error('site terrain: cache write:', errorMessage(e)));
      else if (age !== Infinity) bytes = await this.cache.read(t); // stale beats nothing
    }
    const heights = bytes ? decodeTerrarium(bytes) : undefined;
    if (heights) this.keep(key, now, heights);
    return heights;
  }

  private keep(key: string, now: number, heights: Float32Array): void {
    this.decoded.delete(key);
    this.decoded.set(key, { at: now, heights });
    if (this.decoded.size > DECODED_KEEP) this.decoded.delete(this.decoded.keys().next().value as string);
  }
}
