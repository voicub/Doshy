import type { OvertureRelease } from '@/features/site/domain/site-overture.model';

/**
 * Overture Maps itself: the STAC catalogue and the PMTiles archive. Only the three fixed hosts are contacted, at most 120 requests a minute for the whole
 * server. A refusal is an `OvertureError` (a `SiteError`) with a sentence fit to show; a network failure rejects as it is.
 */
export interface ISiteOvertureGateway {
  /** The latest release and where its buildings archive is: the STAC root names the release, the release's buildings catalogue links the archive. */
  discoverRelease(): Promise<OvertureRelease>;
  /** `length` bytes of the archive at `url` from `offset`: only a real 206 of exactly that size is accepted. */
  readRange(url: string, offset: number, length: number): Promise<Uint8Array>;
}
