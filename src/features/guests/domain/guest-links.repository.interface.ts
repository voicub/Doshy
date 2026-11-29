import type { DbScope } from '@/core/services/db/database.service.interface';
import type { GuestLink } from './guest-link.model';

/** A link ready to store: the token and PIN already hashed (the clear token never reaches the repository). */
export type NewLinkRow = {
  id: string;
  dashboardId: number;
  tokenHash: string;
  pinHash: string | null;
  pinSalt: string | null;
  createdAt: number;
  expiresAt: number | null;
  label: string;
  live: boolean;
  location: boolean;
};

/**
 * The guest links of the database (table `guest_links`). Every method works on the database of `scope`; refusals are `HttpError`s.
 * The database keeps only the SHA-256 of a token, and a PIN only as a salted scrypt hash.
 */
export interface IGuestLinksRepository {
  /** Stores a link and drops the ones that expired more than a week ago. 404 for a plan that is not there, 409 `too_many` past the limit. */
  create(scope: DbScope, row: NewLinkRow): GuestLink;
  /** The links of one plan, newest first. 404 for a plan that is not there. */
  list(scope: DbScope, dashboardId: number): GuestLink[];
  /** Takes a link away for good. False when there was no such link. */
  revoke(scope: DbScope, id: string): boolean;
  /** The link whose token has this hash, or null. Expiry is the caller's call. */
  findByTokenHash(scope: DbScope, tokenHash: string): GuestLink | null;
  /** Remembers that the link was just used (written at most once per minute). */
  touch(scope: DbScope, link: GuestLink, now: number): void;
}
