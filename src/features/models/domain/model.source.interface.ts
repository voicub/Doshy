import type { Failure, ImportOk, LicenseSlug } from './model-library.model';
import type { LinkCredit, ModelSourceId, SourcePage, SourceQuery } from './model-source.model';

/**
 * One library of free 3D models as the server talks to it. Refusals come back as a `Failure` value, never thrown (the routes reply them as they
 * are). A source only ever returns models whose licence it can map to a `LicenseSlug` that lets them be reused; everything else is dropped in
 * `search` and again in `download`. The registry (`model-source.registry.interface.ts`) lists the sources; each one is `@injectable` in
 * `data/sources/<id>.source.ts` and bound in `models.server.module.ts`.
 */
export interface IModelSource {
  readonly id: ModelSourceId;
  readonly label: string;
  /** Needs a key or token from the owner (read from the server environment on every use, never sent to the browser). */
  readonly needsKey: boolean;
  /** The licences this source can return. */
  readonly licenses: readonly LicenseSlug[];
  /** True when the source can be used now: always for a keyless source, else when its key is set (and for "From a link", when links are allowed). */
  isReady(): boolean;
  /** One page of hits (never scored: the use case scores and merges). A missing key is a `needs_key` Failure. `signal` carries the per-source timeout. */
  search(query: SourceQuery, signal: AbortSignal): Promise<SourcePage | Failure>;
  /** Downloads one model by `uid` (the id a hit carried), validates and cleans it (`glb.utils.ts`), and writes its attribution. */
  download(uid: string, signal: AbortSignal): Promise<ImportOk | Failure>;
  /**
   * The bytes of a preview picture, for `GET /api/models/thumb`. `url` is checked against this source's own picture hosts first; sources whose
   * pictures need a key (Poly Pizza) send it here, so the browser never sees it. Sources whose hits carry direct pictures (Sketchfab) omit it.
   */
  thumb?(url: string, signal: AbortSignal): Promise<{ bytes: Uint8Array; mime: string } | Failure>;
}

/**
 * "From a link": a direct .glb, .gltf or .zip address the owner pastes, with the credit the owner types. It has no search, and `download` (which
 * only knows a `uid`) is always refused: the credit is part of the request, so the route calls `downloadLink`. Page addresses of the other libraries
 * are sent to their own source first (`resolveModelPage`, `model-link.utils.ts`).
 */
export interface ILinkSource extends IModelSource {
  downloadLink(url: string, credit: LinkCredit, signal: AbortSignal): Promise<ImportOk | Failure>;
}
