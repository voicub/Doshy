import type { CityQuery } from '@/features/site/domain/site-city.utils';

/** Vectiler, the native tool that turns Nextzen vector tiles into an OBJ. */
export interface ISiteCityGateway {
  /**
   * One run in its own temporary folder (always removed): the gzipped OBJ of the query's tiles. Throws a `SiteError` with a sentence fit to show (tool missing,
   * Nextzen unreachable or refusing the key, too slow, no data, too big); anything else is a plain Error whose text never holds the key.
   */
  run(query: CityQuery, apiKey: string): Promise<Uint8Array>;
}
