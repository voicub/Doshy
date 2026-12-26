import type { Ranked } from './model-rank.utils';
import type { FileCredit, ModelSearchPage, SourceStatus } from './model-source.model';
import type { FinderQuery } from './model-finder.model';
import type {
  AutoOk,
  AutoOptions,
  Failure,
  ImportOk,
  SearchPage,
  SearchParams,
} from './model-library.model';

/**
 * What the routes of /api/models do, one call each. Every call that reaches Sketchfab is rate limited here (a refusal is a `rate_limited`
 * `Failure`) and checks what the request carries, so a route only reads the request and shapes the reply.
 */
export interface IModelLibraryUseCase {
  /** Whether real models can be downloaded (never the token itself), and which libraries are ready (`sources`: a library that needs a key is not ready until it is set). */
  status(): { tokenConfigured: boolean; sources: SourceStatus[] };
  /**
   * The finder's search over one library or all of them (`query.source`). Every source gets its own timeout; one that fails or has no key is reported
   * in `sources` and the others' hits still come back. A single source that fails is a `Failure`. Hits are filtered by licence choice and triangle
   * ceiling, scored (`qualityScore`) and sorted best first; thumbnails of every library but Sketchfab are rewritten to `/api/models/thumb`.
   */
  find(query: FinderQuery): Promise<ModelSearchPage | Failure>;
  /** A preview picture of a hit of `source` at `url` (the source checks the address); only for libraries whose pictures are proxied. */
  thumb(source: string, url: string): Promise<{ bytes: Uint8Array; mime: string } | Failure>;
  /** `?q=&cursor=&heavy=1` for cars; with `scope: 'home'` the finder fields (filter, licence, triangle limit, pbr) apply and hits carry a `score`. */
  search(query: SearchParams): Promise<SearchPage | Failure>;
  /** `{ uid }` (Sketchfab, as before), `{ source, uid }` of a library's model, or `{ source: 'url', url, credit }` for "From a link"; a body that is not one of those is a `bad_request`. Rate limited per kind. */
  download(body: unknown): Promise<ImportOk | Failure>;
  /** The bytes of a file from the owner's computer (a .glb, .gltf or zip, read from its magic bytes) with its credit: validated and cleaned like any download, uid = the file's hash. Rate limited (12 a minute). */
  upload(bytes: Uint8Array, credit: FileCredit): Promise<ImportOk | Failure>;
  /** `{ carId, skip?: uid[], heavy? }`: the best matching model for a catalogue car. */
  auto(body: unknown): Promise<AutoOk | Failure>;
  /** Search results for one catalogue car, best first (the first step of `auto`). */
  candidates(carId: string, opts?: AutoOptions): Promise<Ranked[] | Failure>;
}
