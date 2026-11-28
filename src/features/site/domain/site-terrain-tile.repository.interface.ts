import type { TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';

/** The disk cache of AWS Terrarium PNG tiles (one file per tile, the folder capped at 150 MB, oldest tile out first). */
export interface ISiteTerrainTileCache {
  /** Milliseconds since the tile was stored, or Infinity when there is no file. */
  age(tile: TerrainTileId, now: number): Promise<number>;
  /** The stored bytes, or null when there is no readable file. */
  read(tile: TerrainTileId): Promise<Uint8Array | null>;
  /** Writes the tile atomically, then trims the folder to the cap. Throws when the disk refuses. */
  write(tile: TerrainTileId, bytes: Uint8Array): Promise<void>;
}
