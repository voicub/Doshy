import { HttpError } from '@/core/services/http/http.errors';

/** A refusal that carries how long to wait, for the Retry-After header. */
export class GuestError extends HttpError {
  retryAfter?: number;
  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(status, code, message);
    this.retryAfter = retryAfter;
  }
}

/** The one answer for a link that is unknown, malformed, revoked, expired or whose plan is gone: an address cannot be probed for which of those it is. */
export const guestNotFound = () =>
  new GuestError(404, 'not_found', 'This link does not work (any more).');
