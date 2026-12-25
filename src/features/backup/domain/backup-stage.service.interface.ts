import type { ByteSource } from './zip-reader.utils';

/** An uploaded bundle on disk, read by offset. Close it when done. */
export type StagedFile = ByteSource & { close(): void };

/**
 * Where an uploaded bundle waits (a temp file, never memory) between "preview" and "apply". A staged file is only reachable by its random id and goes away
 * when applied, discarded or after `STAGE_TTL_MS`.
 */
export interface IBackupStage {
  /** Streams the upload to a file; refused (413) past `max` bytes, and nothing is kept then. */
  save(body: ReadableStream | null, max: number): Promise<{ id: string; size: number }>;
  /** Opens a staged file; 404 `gone` when there is none (applied, discarded or expired). */
  open(id: string): StagedFile;
  discard(id: string): void;
  /** Removes staged files older than the time to live. */
  sweep(now?: number): void;
}
