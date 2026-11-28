import type { OvertureRelease, SavedRelease } from '@/features/site/domain/site-overture.model';
import type { TileId } from '@/features/site/domain/site-overture.utils';

/** The disk cache of the Overture source: the building tiles (kept a month, 150 MB, oldest first out) and the release that was current last. */
export interface ISiteOvertureCache {
  /** The release remembered on disk, or undefined when there is none or the file is not what was written. */
  readLatest(): Promise<SavedRelease | undefined>;
  /** Remembers the release. Throws when the disk cannot be written. */
  writeLatest(saved: SavedRelease): Promise<void>;
  /**
   * The tile's decompressed bytes when a young file holds it; an empty array means "the archive has no tile there" (remembered too).
   * Undefined when there is no usable file (none, expired, or damaged).
   */
  readTile(
    release: OvertureRelease['release'],
    tile: TileId,
    now: number,
  ): Promise<Uint8Array | undefined>;
  /** Keeps the tile (`bytes` decompressed, empty for "no tile there"), atomically, then evicts the oldest files over the cap. Throws when the disk cannot be written. */
  writeTile(release: OvertureRelease['release'], tile: TileId, bytes: Uint8Array): Promise<void>;
}
