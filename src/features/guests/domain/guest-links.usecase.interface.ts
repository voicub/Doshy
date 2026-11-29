import type { DbScope } from '@/core/services/db/database.service.interface';
import type { GuestLinkInfo } from './guest-link.model';

/** The owner's side: make, list and turn off the read-only links of a plan. Refusals are `HttpError`s. */
export interface IGuestLinksUseCase {
  /** The links of the plan the query names, newest first. Never a token or a hash. */
  list(scope: DbScope, dashboard: string, now?: number): GuestLinkInfo[];
  /** Checks the body and makes the link. The token is in the answer once and exists nowhere else in the clear. */
  create(
    scope: DbScope,
    body: unknown,
    now?: number,
  ): Promise<{ link: GuestLinkInfo; token: string }>;
  /** Takes a link away: its address stops working at once. 404 when it is not there. */
  revoke(scope: DbScope, id: string): void;
}
