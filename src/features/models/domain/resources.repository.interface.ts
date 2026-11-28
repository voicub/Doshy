import type { DbScope } from '@/core/services/db/database.service.interface';
import type {
  NewResource,
  PutResource,
  ResourceInfo,
  ResourceTotals,
  StoredResource,
} from './resource.model';

/**
 * The server's store of imported files (docs/models.md): 3D models, custom pieces, plan pictures, floor textures, city models, Poly Haven lighting pictures and
 * textures. The same contents under several ids are stored once. Every method works on the database of `scope`; refusals are `HttpError`s.
 */
export interface IResourcesRepository {
  /** Stores or replaces a resource; refused (400, 413, 415) when its id, type, size, contents or the total allowance are wrong, and nothing is written then. `now` and `totalLimit` are for tests. */
  put(scope: DbScope, r: NewResource, now?: number, totalLimit?: number): PutResource;
  /** Details only, newest first, optionally one kind. With `inline`, only JSON resources (custom pieces) are listed, each carrying its parsed contents as `json`. */
  list(
    scope: DbScope,
    opts?: { kind?: string; inline?: boolean },
  ): (ResourceInfo & { json?: unknown })[];
  /** The details and the contents, or null when there is no such resource. */
  get(scope: DbScope, id: string): StoredResource | null;
  /** The details without reading the contents (a revalidating browser only needs the hash), or null. */
  info(scope: DbScope, id: string): ResourceInfo | null;
  /** True when it existed; its contents go too when nothing else uses them. */
  remove(scope: DbScope, id: string): boolean;
  totals(scope: DbScope): ResourceTotals;
}
