import type { Failure } from './model-library.model';

/** What one guarded download is allowed to do. */
export type SafeGetOptions = {
  /**
   * The hosts the URL and every redirect must be on (exact names or `*.suffix`). Absent means any PUBLIC host ("From a link"): the address
   * the name resolves to is still checked against the private, loopback, link-local, metadata and reserved ranges.
   */
  hosts?: readonly string[];
  maxBytes: number;
  timeoutMs: number;
  /** Request headers (a key or token goes here, only for the hosts of the source that owns it). `User-Agent` is always set to `Doshy/<version>`. */
  headers?: Readonly<Record<string, string>>;
  /** Redirects followed, each one re-checked like the first request (default 0 with `hosts`, 3 without). */
  maxRedirects?: number;
  /** Content types the reply may have (`startsWith` match, e.g. `image/`); any other is refused. Absent: any (the caller checks the bytes). */
  types?: readonly string[];
  signal?: AbortSignal;
};

export type SafeGetReply = { bytes: Uint8Array; contentType: string; url: string };

/**
 * The one way this server fetches a model, a picture or a library's JSON: https only, no credentials or ports in the URL, host allow list or
 * public addresses only (DNS rebinding safe: the address that was checked is the address that is connected to), redirects re-checked, a byte cap
 * while reading, a timeout, and no cookies. Refusals are `Failure` values: `bad_request` (not an https link or a private address),
 * `not_allowed` (host or redirect not allowed, wrong content type, upstream 401 or 403), `too_big`, `no_match` (404), `rate_limited` (429),
 * `upstream` (other bad answer), `offline` (cannot connect), the sentences never contain the headers (so never a key).
 */
export interface ISafeFetch {
  get(url: string, options: SafeGetOptions): Promise<SafeGetReply | Failure>;
}
