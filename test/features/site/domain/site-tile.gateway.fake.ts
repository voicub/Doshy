import { FakeBase } from '@test/support/fake-base';
import type { ISiteTileGateway } from '@/features/site/domain/site-tile.gateway.interface';
import type { TileId, TileProvider } from '@/features/site/domain/site-tiles.utils';

/** A provider that answers one picture for every tile (null = it answered something that is not a picture). */
export class FakeSiteTileGateway
  extends FakeBase<keyof ISiteTileGateway>
  implements ISiteTileGateway
{
  constructor(public picture: Uint8Array | null) {
    super();
  }

  async download(p: TileProvider, t: TileId): Promise<Uint8Array | null> {
    await this.enter('download', [p, t]);
    return this.picture;
  }
}
