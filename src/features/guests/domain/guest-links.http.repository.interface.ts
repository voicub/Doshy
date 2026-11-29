import type { GuestLinkInfo, NewLinkInput } from './guest-link.model';

/** The owner's calls to /api/db/guest-links (make, list and turn off a plan's read-only links). Failures are `ApiError` and `NetError`. */
export interface IGuestLinksClient {
  list(dashboardId: number): Promise<GuestLinkInfo[]>;
  /** Make a link. `token` is the secret part of its address and exists only in this answer. */
  create(input: NewLinkInput): Promise<{ link: GuestLinkInfo; token: string }>;
  revoke(id: string): Promise<void>;
}
