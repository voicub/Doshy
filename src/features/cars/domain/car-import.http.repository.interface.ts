import type { SearchPage } from '@/features/models/domain/model-library.model';
import type { AutoDownload, ModelDownload } from './car-import.model';

/**
 * The browser's calls to the model library routes of our own server (/api/models/*, which hold the Sketchfab token). Every failure is a
 * `FinderError` with a plain-language message; an aborted call rejects with the browser's `AbortError`.
 */
export interface ICarImportClient {
  search(
    q: string,
    opts: { cursor?: string | null; heavy: boolean },
    signal?: AbortSignal,
  ): Promise<SearchPage>;
  /** The clean .glb of one Sketchfab model with its credits. */
  download(uid: string, signal?: AbortSignal): Promise<ModelDownload>;
  /** The server picks the best model for a catalogue car itself (model-rank.utils.ts), skipping `skip` (models already tried), and sends it back. */
  autoDownload(carId: string, skip: string[], signal?: AbortSignal): Promise<AutoDownload>;
  /** Is a Sketchfab token set on the server? (The token itself never leaves it.) */
  tokenStatus(): Promise<boolean>;
}
