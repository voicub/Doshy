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

/** A request from the browser to our own map routes that did not work. Its message is always a plain sentence (ours, or the one the route answered with), safe to show. */
export class MapClientError extends Error {
  override name = 'MapClientError';
}

/** The sentence to show for a caught failure: a `MapClientError`'s own text, anything else the fallback (never a runtime message). By name: the class can be loaded twice (a module reset in a test). */
export const clientMessage = (
  e: unknown,
  fallback = 'That could not be done right now.',
): string => (e instanceof Error && e.name === 'MapClientError' ? e.message : fallback);
