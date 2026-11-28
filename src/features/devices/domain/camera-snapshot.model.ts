export type CameraStatus = 'loading' | 'live' | 'error';

/** What a camera card shows: the newest picture (an object URL), whether the last ask worked, and when the picture last confirmed. */
export type CameraSnapshot = { src: string | null; status: CameraStatus; at: number | null };

/** The answer to one ask for a camera still. `unchanged` = the server's 304, `busy` = asked a moment too soon (429). */
export type CameraStill =
  | { kind: 'image'; blob: Blob; etag: string | null }
  | { kind: 'unchanged' }
  | { kind: 'busy' }
  | { kind: 'failed' };
