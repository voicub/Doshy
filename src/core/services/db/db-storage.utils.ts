import { documentSync } from '@/core/di/document-sync.runtime';
import type { DbStorage, DocKind } from './document-sync.service.interface';

/**
 * `StateStorage` for zustand's `createJSONStorage`, backed by the browser's localStorage and kept in step with the server database.
 * Call once per persisted store, then `bind` the store's rehydrate. See docs/database.md.
 */
export const dbStorage = (
  name: string,
  kind: DocKind,
  version: number,
  isStarter?: (plan: unknown) => boolean,
): DbStorage => documentSync.storage(name, kind, version, isStarter);
