import type { TileId, TileProvider } from '@/features/site/domain/site-tiles.utils';

/** The disk cache of map pictures: `data/site-tiles/<provider key>/<z>/<x>/<y>.jpg` (the extension is historic: the bytes are sniffed, never the name), bounded by size. */
export interface ISiteTileCache {
  /** The stored bytes, or null when there is no readable file. */
  read(provider: TileProvider, tile: TileId): Promise<Uint8Array | null>;
  /** Makes room (oldest files first) and writes the picture atomically. Throws when the disk refuses. */
  write(provider: TileProvider, tile: TileId, bytes: Uint8Array): Promise<void>;
}
