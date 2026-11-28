import type { TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';

/** AWS Terrain Tiles, the only host the terrain route ever contacts. */
export interface ISiteTerrainTileGateway {
  /** The PNG bytes of one tile as the dataset answered them, or null for anything that is not a plain Terrarium picture. Throws when the dataset cannot be reached. */
  download(tile: TerrainTileId): Promise<Uint8Array | null>;
}
