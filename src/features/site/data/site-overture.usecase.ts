// Use case of GET /api/site/overture: the buildings of a site out of Overture Maps' current release. It finds the release (remembered 24 h, in memory and on disk),
// reads the z14 vector tiles from the disk cache or, on a miss, out of the PMTiles archive with range requests, and maps them to `SiteBuilding`s.
import { inject, injectable } from 'inversify';
import { errorMessage } from '@/core/utils/guards.utils';
import { EXTERNAL_OFF_MESSAGE, externalDataEnabled } from '@/core/utils/external-data.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { decodeMvt } from '@/features/site/domain/mvt.utils';
import {
  HEADER_BYTES,
  inflateTile,
  locateTile,
  parseHeader,
  readRootDirectory,
  type DirEntry,
  type PmHeader,
  type RangeFn,
} from '@/features/site/domain/pmtiles.utils';
import { answerOf, siteFailure, type SiteAnswer } from '@/features/site/domain/site-answer.model';
import type { OvertureAnswer } from '@/features/site/domain/site-external.utils';
import {
  MAX_ARCHIVES,
  MAX_STORED_TILE,
  MAX_TILE_BYTES,
  OVERTURE_ATTRIBUTION,
  RELEASE_TTL_MS,
} from '@/features/site/domain/site-overture.constants';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import type { ISiteOvertureGateway } from '@/features/site/domain/site-overture.gateway.interface';
import type { OvertureRelease, SavedRelease } from '@/features/site/domain/site-overture.model';
import type { ISiteOvertureCache } from '@/features/site/domain/site-overture.repository.interface';
import type { ISiteOvertureUseCase } from '@/features/site/domain/site-overture.usecase.interface';
import {
  assembleBuildings,
  buildingsOfTile,
  overtureTiles,
  type TileBuildings,
  type TileId,
} from '@/features/site/domain/site-overture.utils';
import { parseSiteQuery } from '@/features/site/domain/site-query.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import { SITE_TYPES } from '@/features/site/domain/site.types';

type Archive = {
  release: OvertureRelease;
  header: PmHeader;
  root: DirEntry[];
  leaves: Map<number, DirEntry[]>;
};

@injectable()
export class SiteOvertureUseCase implements ISiteOvertureUseCase {
  /** Any request, cached or not: a flood of building requests is refused before it costs anything. */
  private readonly anyRequest = windowLimiter(30, 60_000);
  private known: SavedRelease | undefined;
  private readonly archives = new Map<string, Promise<Archive>>();

  constructor(
    @inject(SITE_TYPES.OvertureCache) private readonly cache: ISiteOvertureCache,
    @inject(SITE_TYPES.OvertureGateway) private readonly gateway: ISiteOvertureGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async load(params: URLSearchParams): Promise<SiteAnswer<OvertureAnswer>> {
    if (!externalDataEnabled()) return siteFailure(403, EXTERNAL_OFF_MESSAGE);
    if (!this.anyRequest())
      return siteFailure(429, 'Too many building requests at once. Try again in a moment.');
    const q = parseSiteQuery(params);
    if (typeof q === 'string') return siteFailure(400, q);
    return answerOf(
      () => this.buildings(q),
      'Something went wrong while loading the Overture Maps buildings.',
      (e) => this.logger.error('site overture:', e),
    );
  }

  /**
   * The buildings of a site from Overture's current release. Throws a `SiteError` with a sentence fit to show when no tile could be read (the client then keeps
   * the OpenStreetMap buildings and says so); a tile that failed while others worked is skipped and counted in `failed`.
   */
  private async buildings(q: { lat: number; lon: number; radius: number }): Promise<OvertureAnswer> {
    const center = { lat: q.lat, lon: q.lon };
    const ids = overtureTiles(center, q.radius);
    if (!ids) throw new SiteError(400, 'That area needs too many building tiles.');
    const release = await this.currentRelease();
    const settled = await Promise.allSettled(
      ids.map(async (t): Promise<TileBuildings> => {
        const bytes = await this.tile(t, release);
        return bytes.length === 0
          ? { entries: [], parts: new Map() }
          : buildingsOfTile(decodeMvt(bytes, ['building', 'building_part']), t, center);
      }),
    );
    const ok = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (ok.length === 0) {
      const first = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
      throw first?.reason instanceof SiteError
        ? first.reason
        : new OvertureError(502, 'Overture Maps could not be read just now.');
    }
    const buildings = assembleBuildings(ok, q.radius);
    return {
      release: release.release,
      buildings,
      tiles: ok.length,
      failed: ids.length - ok.length,
      withHeight: buildings.filter((b) => b.real).length,
      attribution: OVERTURE_ATTRIBUTION,
    };
  }

  /** The release to read: remembered for RELEASE_TTL_MS (in memory, and on disk across restarts); when the catalogue cannot be reached the last known one is used. */
  private async currentRelease(): Promise<OvertureRelease> {
    const now = Date.now();
    if (this.known && now - this.known.at < RELEASE_TTL_MS) return this.known.release;
    const remembered = await this.cache.readLatest();
    if (remembered && now - remembered.at < RELEASE_TTL_MS) {
      this.known = remembered;
      return remembered.release;
    }
    try {
      const release = await this.gateway.discoverRelease();
      this.known = { at: now, release };
      await this.cache.writeLatest(this.known).catch(() => {});
      return release;
    } catch (e) {
      if (remembered) return remembered.release; // stale beats nothing: its cached tiles still work, and the archive may still be there
      throw e instanceof SiteError ? e : new OvertureError(502, 'Overture Maps could not be reached.');
    }
  }

  private archiveOf(release: OvertureRelease, range: RangeFn): Promise<Archive> {
    const key = release.release;
    let job = this.archives.get(key);
    if (!job) {
      job = (async () => {
        const header = parseHeader(await range(0, HEADER_BYTES));
        if (header.tileType !== 1 || header.maxZoom < 14)
          throw new OvertureError(502, 'Overture Maps changed its tile format.');
        return {
          release,
          header,
          root: await readRootDirectory(range, header),
          leaves: new Map<number, DirEntry[]>(),
        };
      })();
      this.archives.set(key, job);
      job.catch(() => this.archives.delete(key)); // a failure is not remembered
      if (this.archives.size > MAX_ARCHIVES) this.archives.delete(this.archives.keys().next().value as string);
    }
    return job;
  }

  /**
   * One tile's decompressed bytes: from the disk cache (a young file), else out of the archive with range requests and stored for next time. An empty
   * result (`new Uint8Array()`) means the archive has no tile there (no buildings): it is remembered too. Throws a `SiteError` when the archive could not be read.
   */
  private async tile(t: TileId, release: OvertureRelease): Promise<Uint8Array> {
    const cached = await this.cache.readTile(release.release, t, Date.now());
    if (cached) return cached;
    const range: RangeFn = (offset, length) => this.gateway.readRange(release.url, offset, length);
    const archive = await this.archiveOf(release, range);
    const at = await locateTile(range, archive.header, archive.root, t.z, t.x, t.y, {
      directoryCache: archive.leaves,
    });
    if (!at) {
      await this.store(release, t, new Uint8Array());
      return new Uint8Array();
    }
    if (at.length > MAX_STORED_TILE)
      throw new OvertureError(502, 'An Overture Maps tile is unexpectedly large.');
    const tile = inflateTile(await range(at.offset, at.length), archive.header, MAX_TILE_BYTES);
    await this.store(release, t, tile);
    return tile;
  }

  /** A cache that cannot be written costs speed, not the answer. */
  private async store(release: OvertureRelease, t: TileId, bytes: Uint8Array): Promise<void> {
    try {
      await this.cache.writeTile(release.release, t, bytes);
    } catch (e) {
      this.logger.error('site overture: cache write:', errorMessage(e));
    }
  }
}
