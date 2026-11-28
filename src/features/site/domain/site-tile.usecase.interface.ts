import type { SiteTileAnswer } from '@/features/site/domain/site-tile.model';

export interface ISiteTileUseCase {
  /** One map tile: `layer` is the raw `?layer=` value, `z`, `x`, `y` the raw path segments (only plain integers of a tile that exists reach the provider). */
  load(layer: string | null, z: string, x: string, y: string): Promise<SiteTileAnswer>;
}
