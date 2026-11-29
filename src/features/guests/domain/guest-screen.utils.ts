/** A failed call of the guest page. */
export type GuestFail = {
  ok: false;
  /** the HTTP status; 0 = the server could not be reached */
  status: number;
  /** the server's short code (`wrong_pin`, `locked`, `pin_required`, `not_found`, `slow_down`, ...) */
  code: string;
  message: string;
  /** seconds until a refused request is worth repeating (from `Retry-After`), or null */
  retryAfter: number | null;
};
export type Got<T> = { ok: true; value: T } | GuestFail;

/** What the guest page shows. `ready` has the plan's name and whether read-only live states are on. */
export type GuestScreen =
  | { kind: 'loading' }
  | { kind: 'pin' }
  | { kind: 'gone' }
  | { kind: 'problem'; message: string }
  | { kind: 'ready'; name: string; live: boolean };

/** What the page shows after a request failed: the link is gone, the PIN is needed, or a problem in words (the page keeps what it has and offers to try again). */
export function screenAfter(
  f: GuestFail,
): { kind: 'gone' } | { kind: 'pin' } | { kind: 'problem'; message: string } {
  if (f.status === 404) return { kind: 'gone' };
  if (f.status === 401 && f.code === 'pin_required') return { kind: 'pin' };
  return { kind: 'problem', message: f.message };
}

/** What the page shows when the first question (does this link need a PIN?) failed: a hiccup of the network or the server is a problem, anything else means the link does not work. */
export function screenAfterSessionFail(
  f: GuestFail,
): { kind: 'gone' } | { kind: 'problem'; message: string } {
  return f.status === 0 || f.status >= 500 || f.status === 429
    ? { kind: 'problem', message: f.message }
    : { kind: 'gone' };
}
