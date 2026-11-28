import { FakeBase } from '@test/support/fake-base';
import { OVERTURE_TTL_MS } from '@/features/site/domain/site-overture.constants';
import type { SavedRelease } from '@/features/site/domain/site-overture.model';
import type { ISiteOvertureCache } from '@/features/site/domain/site-overture.repository.interface';
import type { TileId } from '@/features/site/domain/site-overture.utils';

type Stored = { bytes: Uint8Array; at: number };

/** The Overture disk cache in memory: tiles expire after a month like the files, an empty tile means "no tile there". */
export class FakeSiteOvertureCache
  extends FakeBase<keyof ISiteOvertureCache>
  implements ISiteOvertureCache
{
  latest: SavedRelease | undefined;
  private tiles = new Map<string, Stored>();

  private static key(release: string, t: TileId): string {
    return `${release}/${t.z}/${t.x}/${t.y}`;
  }

  /** Puts a tile in as if it had been stored at `at` (epoch ms, default now). */
  seedTile(release: string, t: TileId, bytes: Uint8Array, at = Date.now()): this {
    this.tiles = new Map(this.tiles).set(FakeSiteOvertureCache.key(release, t), { bytes, at });
    return this;
  }

  hasTile(release: string, t: TileId): boolean {
    return this.tiles.has(FakeSiteOvertureCache.key(release, t));
  }

  tileBytes(release: string, t: TileId): Uint8Array | undefined {
    return this.tiles.get(FakeSiteOvertureCache.key(release, t))?.bytes;
  }

  async readLatest(): Promise<SavedRelease | undefined> {
    await this.enter('readLatest', []);
    return this.latest;
  }

  async writeLatest(saved: SavedRelease): Promise<void> {
    await this.enter('writeLatest', [saved]);
    this.latest = saved;
  }

  async readTile(release: string, t: TileId, now: number): Promise<Uint8Array | undefined> {
    await this.enter('readTile', [release, t, now]);
    const hit = this.tiles.get(FakeSiteOvertureCache.key(release, t));
    return hit && now - hit.at < OVERTURE_TTL_MS ? hit.bytes : undefined;
  }

  async writeTile(release: string, t: TileId, bytes: Uint8Array): Promise<void> {
    await this.enter('writeTile', [release, t, bytes]);
    this.seedTile(release, t, bytes);
  }
}
