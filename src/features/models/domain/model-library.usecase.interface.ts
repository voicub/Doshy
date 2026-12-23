import type { Ranked } from './model-rank.utils';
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
  /** Whether real models can be downloaded (never the token itself). */
  status(): { tokenConfigured: boolean };
  /** `?q=&cursor=&heavy=1` for cars; with `scope: 'home'` the finder fields (filter, licence, triangle limit, pbr) apply and hits carry a `score`. */
  search(query: SearchParams): Promise<SearchPage | Failure>;
  /** `{ uid }` of a Sketchfab model; a body that is not that is a `bad_request`. */
  download(body: unknown): Promise<ImportOk | Failure>;
  /** `{ carId, skip?: uid[], heavy? }`: the best matching model for a catalogue car. */
  auto(body: unknown): Promise<AutoOk | Failure>;
  /** Search results for one catalogue car, best first (the first step of `auto`). */
  candidates(carId: string, opts?: AutoOptions): Promise<Ranked[] | Failure>;
}
