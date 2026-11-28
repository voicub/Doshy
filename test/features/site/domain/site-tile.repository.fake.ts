import { FakeBase } from '@test/support/fake-base';
import type { ISiteTileCache } from '@/features/site/domain/site-tile.repository.interface';
import type { TileId, TileProvider } from '@/features/site/domain/site-tiles.utils';

const keyOf = (p: TileProvider, t: TileId) => `${p.key}/${t.z}/${t.x}/${t.y}`;

/** Pictures kept in memory, one per provider and tile. */
export class FakeSiteTileCache extends FakeBase<keyof ISiteTileCache> implements ISiteTileCache {
  readonly files = new Map<string, Uint8Array>();

  seed(p: TileProvider, t: TileId, bytes: Uint8Array): this {
    this.files.set(keyOf(p, t), bytes);
    return this;
  }

  async read(p: TileProvider, t: TileId): Promise<Uint8Array | null> {
    await this.enter('read', [p, t]);
    return this.files.get(keyOf(p, t)) ?? null;
  }

  async write(p: TileProvider, t: TileId, bytes: Uint8Array): Promise<void> {
    await this.enter('write', [p, t, bytes]);
    this.files.set(keyOf(p, t), bytes);
  }
}
