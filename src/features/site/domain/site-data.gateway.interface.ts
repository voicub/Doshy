import type { SiteDataEntry } from '@/features/site/domain/site-data.repository.interface';

/** OpenStreetMap (Overpass) and Open-Meteo elevation, the two third parties behind GET /api/site/data. */
export interface ISiteDataGateway {
  /** Asks both at once and puts the answer together. Throws a SiteError (502) only when neither answered. */
  build(lat: number, lon: number, radius: number, now: number): Promise<SiteDataEntry>;
}
