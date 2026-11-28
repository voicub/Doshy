import { FakeBase } from '@test/support/fake-base';
import type { ISiteTerrainTileCache } from '@/features/site/domain/site-terrain-tile.repository.interface';
import { tileKey, type TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';

/** Tiles kept in memory, each with the age it should report. */
export class FakeSiteTerrainTileCache
  extends FakeBase<keyof ISiteTerrainTileCache>
  implements ISiteTerrainTileCache
{
  private readonly tiles = new Map<string, { bytes: Uint8Array; ageMs: number }>();

  /** Puts a tile in the cache as if it was stored `ageMs` ago. */
  seed(tile: TerrainTileId, bytes: Uint8Array, ageMs = 0): this {
    this.tiles.set(tileKey(tile), { bytes, ageMs });
    return this;
  }

  has(tile: TerrainTileId): boolean {
    return this.tiles.has(tileKey(tile));
  }

  async age(tile: TerrainTileId, now: number): Promise<number> {
    await this.enter('age', [tile, now]);
    return this.tiles.get(tileKey(tile))?.ageMs ?? Infinity;
  }

  async read(tile: TerrainTileId): Promise<Uint8Array | null> {
    await this.enter('read', [tile]);
    return this.tiles.get(tileKey(tile))?.bytes ?? null;
  }

  async write(tile: TerrainTileId, bytes: Uint8Array): Promise<void> {
    await this.enter('write', [tile, bytes]);
    this.tiles.set(tileKey(tile), { bytes, ageMs: 0 });
  }
}
