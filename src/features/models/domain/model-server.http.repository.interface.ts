import type { StoredModel } from './model-template.model';

/**
 * The browser's calls to the server's model files (/api/db/resources, kind "model"). Failures are the errors of the database transport:
 * `NetError` (try again later) and `ApiError` (the server said no, with a readable message).
 */
export interface IModelServerClient {
  put(id: string, m: StoredModel, name?: string): Promise<void>;
  /** The file, or undefined when the server does not have it. */
  get(id: string): Promise<StoredModel | undefined>;
  /** Deleting something that is already gone counts as done. */
  remove(id: string): Promise<void>;
  /** The ids of every model the server keeps. */
  listIds(): Promise<string[]>;
  /** Whether the page is a guest's (a shared link): models then come from `getAsGuest` and are never kept in this browser. */
  onGuestPage(): boolean;
  /** A model of the shared plan the page shows, or undefined (the piece then shows its stand-in box). */
  getAsGuest(id: string): Promise<StoredModel | undefined>;
}
