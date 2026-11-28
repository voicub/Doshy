/**
 * The offline service worker (public/sw.js) from the page's side (docs/offline.md): registering it in production builds, watching for a newer one, replacing it and
 * throwing its caches away. The worker cannot run in `next dev` (a stale worker would serve old files while editing), and does not run on plain http except on localhost.
 */
export interface IOfflineWorker {
  /** False on plain http (outside localhost), in old browsers and on the server: the Display row and the worker are then absent. */
  supported(): boolean;
  /**
   * Production: registers the worker and calls `onWaiting` whenever a newer one has installed and waits for "Reload" (never on the very first install: there is nothing to replace).
   * Development: removes a worker an earlier production run left on this address, so hot reload is never served from a cache. Starting twice does nothing; a failure (private window, blocked storage) is swallowed.
   */
  start(onWaiting: (worker: ServiceWorker) => void): Promise<void>;
  /** Stops asking for a newer worker; `start` may then run again. */
  stop(): void;
  /** Unregisters Doshy's worker and deletes every Doshy cache (other sites' are not touched), then reloads the page. Does nothing when unsupported. */
  clearCache(): Promise<void>;
  /** The waiting worker takes over, and the page reloads once when it has. */
  applyUpdate(waiting: ServiceWorker): void;
}
