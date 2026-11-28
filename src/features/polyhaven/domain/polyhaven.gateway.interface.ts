import type { HdriRes, PhItem, PhType } from '@/features/polyhaven/domain/polyhaven.utils';

export type DownloadKind = 'hdri' | 'material' | 'model';
export type Download = { bytes: Uint8Array; mime: string };

/** The server's polite client for Poly Haven: the listing, preview pictures and asset files, all cached. Failures are `PhError`s. */
export interface IPolyHavenGateway {
  list(type: PhType): Promise<PhItem[]>;
  /** The listing entry of one asset, or undefined when Poly Haven has no such id. */
  item(type: PhType, id: string): Promise<PhItem | undefined>;
  thumb(id: string, size: 128 | 256, v?: string): Promise<Uint8Array>;
  download(kind: DownloadKind, id: string, res: HdriRes): Promise<Download>;
}
