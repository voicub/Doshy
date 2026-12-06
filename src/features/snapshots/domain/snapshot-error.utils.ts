/** A picture or video that could not be made, with a plain sentence of why (ours, written for people): its message is safe to show. */
export class SnapshotError extends Error {}

/** The sentence to show for a caught failure: a `SnapshotError`'s own text, anything else the fallback (never a browser's runtime message). */
export const snapshotMessage = (e: unknown, fallback: string): string =>
  e instanceof SnapshotError ? e.message : fallback;
