import type { TileId, TileProvider } from '@/features/site/domain/site-tiles.utils';

/** The satellite or street picture provider. */
export interface ISiteTileGateway {
  /** The picture at most 2 MB long, or null for anything the provider answered wrongly. Throws when the provider cannot be reached. */
  download(provider: TileProvider, tile: TileId): Promise<Uint8Array | null>;
}
