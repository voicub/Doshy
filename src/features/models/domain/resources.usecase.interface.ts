import type { DbScope } from '@/core/services/db/database.service.interface';
import type {
  PutResource,
  ResourceHead,
  ResourceInfo,
  ResourceTotals,
  StoredResource,
} from './resource.model';

/** What the routes of /api/db/resources do, one call each. A file that is not there is a 404 `HttpError`. */
export interface IResourcesUseCase {
  /** Resources without their contents, newest first, with the totals. `inline` adds each piece's parsed JSON as `json`. */
  list(
    scope: DbScope,
    query: { kind?: string; inline: boolean },
  ): { resources: (ResourceInfo & { json?: unknown })[]; totals: ResourceTotals };
  /** Keeps the file the request carried (`head` from `parseResourceHead`, the body already read). */
  save(scope: DbScope, head: ResourceHead, mime: string, data: Uint8Array): PutResource;
  /** The details of a resource without its contents; 404 when there is none. */
  info(scope: DbScope, id: string): ResourceInfo;
  /** The file itself; 404 when there is none (also when it was deleted since `info`). */
  file(scope: DbScope, id: string): StoredResource;
  /** 404 when there is none. */
  remove(scope: DbScope, id: string): void;
}
