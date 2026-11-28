import { FakeBase } from '@test/support/fake-base';
import type { ISiteTerrainTileGateway } from '@/features/site/domain/site-terrain-tile.gateway.interface';
import { tileKey, type TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';

/** The dataset: answers the PNG set for a tile, else the default one, else null (not a Terrarium picture). */
export class FakeSiteTerrainTileGateway
  extends FakeBase<keyof ISiteTerrainTileGateway>
  implements ISiteTerrainTileGateway
{
  private readonly tiles = new Map<string, Uint8Array | null>();

  constructor(private fallback: Uint8Array | null) {
    super();
  }

  setTile(tile: TerrainTileId, bytes: Uint8Array | null): this {
    this.tiles.set(tileKey(tile), bytes);
    return this;
  }

  setFallback(bytes: Uint8Array | null): this {
    this.fallback = bytes;
    return this;
  }

  async download(tile: TerrainTileId): Promise<Uint8Array | null> {
    await this.enter('download', [tile]);
    return this.tiles.has(tileKey(tile)) ? (this.tiles.get(tileKey(tile)) ?? null) : this.fallback;
  }
}
