import type { HdriRes, PhItem, PhPage, PhType } from '@/features/polyhaven/domain/polyhaven.utils';

/** The browser side of Poly Haven: asks this app's own /api/polyhaven routes (never Poly Haven directly). Failures are `PhRequestError`s (an abort stays an AbortError). */
export interface IPolyHavenClient {
  /** One page of the listing; `filter` is a chip id from `PH_FILTERS`. */
  browse(
    type: PhType,
    p: { q: string; filter?: string; page: number },
    signal?: AbortSignal,
  ): Promise<PhPage>;
  /** The asset's file, fetched through this server. hdri: pass the size for the tier (`hdriResFor`). */
  download(
    kind: 'hdri' | 'material' | 'model',
    id: string,
    res?: HdriRes,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer>;
  /** Keeps a downloaded HDRI or texture as a resource and returns its id. The details travel with it (which asset, its name and credit) for the Data panel and exports. */
  keepAsResource(
    kind: 'hdri' | 'material',
    item: Pick<PhItem, 'id' | 'name' | 'authors'>,
    bytes: ArrayBuffer,
  ): Promise<string>;
}
