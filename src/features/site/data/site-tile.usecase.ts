import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { EXTERNAL_OFF_MESSAGE, externalDataEnabled } from '@/core/utils/external-data.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { sniffImage } from '@/core/utils/image-sniff.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import type { ISiteTileGateway } from '@/features/site/domain/site-tile.gateway.interface';
import type { SiteTileAnswer } from '@/features/site/domain/site-tile.model';
import type { ISiteTileCache } from '@/features/site/domain/site-tile.repository.interface';
import type { ISiteTileUseCase } from '@/features/site/domain/site-tile.usecase.interface';
import { layerProvider, parseTile, type TileId, type TileProvider } from '@/features/site/domain/site-tiles.utils';
import { SITE_TYPES } from '@/features/site/domain/site.types';

const TOO_MANY = 'Too many pictures asked for at once. Try again in a moment.';

@injectable()
export class SiteTileUseCase implements ISiteTileUseCase {
  // A scene load is ~10-40 tiles: any request is cheap when cached, so the cap on requests is wide; the cap on upstream fetches protects the provider.
  private readonly anyRequest = windowLimiter(600, 60_000);
  private readonly upstreamFetch = windowLimiter(150, 60_000);
  private readonly inFlight = new Map<string, Promise<Uint8Array | null>>();

  constructor(
    @inject(SITE_TYPES.TileCache) private readonly cache: ISiteTileCache,
    @inject(SITE_TYPES.TileGateway) private readonly gateway: ISiteTileGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async load(layerParam: string | null, z: string, x: string, y: string): Promise<SiteTileAnswer> {
    if (!this.anyRequest()) return { ok: false, status: 429, error: TOO_MANY };
    const { layer, provider: p } = layerProvider(layerParam, { SITE_TILE_URL: process.env.SITE_TILE_URL, SITE_TILE_MAX_ZOOM: process.env.SITE_TILE_MAX_ZOOM, SITE_TILE_CREDIT: process.env.SITE_TILE_CREDIT });
    if (layer === 'streets' && !externalDataEnabled()) return { ok: false, status: 403, error: EXTERNAL_OFF_MESSAGE };
    const t = parseTile(z, x, y, p.maxZoom);
    if (!t) return { ok: false, status: /^\d+$/.test(z) && Number(z) > p.maxZoom ? 404 : 400, error: 'That map tile does not exist.', headers: { 'x-tile-max-zoom': String(p.maxZoom) } };
    let bytes = await this.cache.read(p, t);
    if (bytes && !sniffImage(bytes)) bytes = null; // a damaged cache file is fetched again
    if (!bytes) {
      if (!this.upstreamFetch()) return { ok: false, status: 429, error: TOO_MANY };
      bytes = await this.shared(p, t);
    }
    const type = bytes && sniffImage(bytes);
    if (!bytes || !type) return { ok: false, status: 502, error: 'The satellite picture service did not answer. Try again later.' };
    return { ok: true, bytes, type, credit: p.credit, maxZoom: p.maxZoom };
  }

  /** The picture from the provider; callers asking for the same tile at once share one download. */
  private shared(p: TileProvider, t: TileId): Promise<Uint8Array | null> {
    const key = `${p.key}/${t.z}/${t.x}/${t.y}`;
    let job = this.inFlight.get(key);
    if (!job) {
      job = this.fetchAndStore(p, t)
        .catch((e: unknown) => {
          this.logger.error('site tile:', errorMessage(e));
          return null;
        })
        .finally(() => this.inFlight.delete(key));
      this.inFlight.set(key, job);
    }
    return job;
  }

  private async fetchAndStore(p: TileProvider, t: TileId): Promise<Uint8Array | null> {
    const bytes = await this.gateway.download(p, t);
    if (!bytes) return null;
    try {
      await this.cache.write(p, t, bytes);
    } catch (e) {
      this.logger.error('site tile cache:', errorMessage(e)); // serving still works without the cache
    }
    return bytes;
  }
}
