/** A refusal or failure with the status the route answers and a plain sentence (never HA's own text, never the token). */
export class MapError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const NOT_ADMIN =
  'Home Assistant says this access token does not belong to an administrator, so it cannot list or change this.';
export const UNREACHABLE = 'Home Assistant unreachable.';

/** A caught value as the plain sentence for the user. `notEditable` is what a HA `not_found` means for this kind of item. */
export function plainError(e: unknown, notEditable: string): MapError {
  if (e instanceof MapError) return e;
  const code =
    e instanceof Error && 'haCode' in e && typeof e.haCode === 'string' ? e.haCode : undefined;
  if (code === 'unauthorized') return new MapError(403, NOT_ADMIN);
  if (code === 'not_found') return new MapError(404, notEditable);
  if (code) return new MapError(400, 'Home Assistant did not accept that change.');
  if (e instanceof Error && e.message === 'Home Assistant refused the token')
    return new MapError(502, 'Home Assistant refused the access token.');
  return new MapError(502, UNREACHABLE);
}
