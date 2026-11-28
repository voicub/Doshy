import type { Failure, ImportOk, SearchPage, SearchParams } from './model-library.model';

/**
 * Sketchfab as the server talks to it (https://api.sketchfab.com/v3). Refusals come back as a `Failure` value, never thrown: the routes reply
 * them as they are. Only CC0, CC BY and CC BY-SA models that are downloadable are ever returned.
 */
export interface ISketchfabGateway {
  /** Whether the owner's own API token is set (downloads need it, searching does not). */
  hasToken(): boolean;
  /** One page of models: one query per allowed licence, interleaved. `cursor` is a page link from an earlier page. */
  search(params: SearchParams): Promise<SearchPage | Failure>;
  /** Downloads one model by its uid, checks it, strips cameras, lights and extras, and writes its attribution. */
  download(uid: string): Promise<ImportOk | Failure>;
}
