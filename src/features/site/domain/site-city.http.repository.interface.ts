import type { CityLoaded, CityPlace } from './site-city-loaded.model';
import type { CityWant } from './site-city-state.utils';
import type { CityFile } from './site-city.model';

/** The browser's port to the city model: a Vectiler run on the server, a file kept as a resource, and the import of a new file. Rejects with an Error whose message is the sentence to show. */
export interface ISiteCityClient {
  /** Fetch and parse what `want` names (a Vectiler run skips its cache with `fresh`). */
  load(want: CityWant, fresh: boolean, signal: AbortSignal): Promise<Omit<CityLoaded, 'key'>>;
  /** Check, pack and store an OBJ the owner made elsewhere as a resource of kind "city". */
  importFile(file: File, place: CityPlace): Promise<CityFile>;
}
