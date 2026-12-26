import { injectable } from 'inversify';
import type { IModelCache } from '@/features/models/domain/model-cache.repository.interface';
import type { StoredModel } from '@/features/models/domain/model-template.model';

const DB = 'housey-models';
const STORE = 'models';

/** This browser's copy of the model files, in IndexedDB (database `housey-models`, saved models stay readable across versions). */
@injectable()
export class ModelCacheIndexedDbRepository implements IModelCache {
  private opened: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined')
        return reject(new Error('This browser cannot keep 3D models (private mode?).'));
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Could not open the model storage.'));
    }).catch((e) => {
      this.opened = null;
      throw e;
    });
    return this.opened;
  }

  private async run<T>(
    mode: IDBTransactionMode,
    fn: (s: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Model storage failed.'));
    });
  }

  put(id: string, m: StoredModel): Promise<void> {
    return this.run('readwrite', (s) => s.put(m, id)).then(() => undefined);
  }

  get(id: string): Promise<StoredModel | undefined> {
    return this.run<StoredModel | undefined>('readonly', (s) => s.get(id)).catch(() => undefined);
  }

  has(id: string): Promise<boolean> {
    return this.run('readonly', (s) => s.count(id)).then(
      (n) => n > 0,
      () => false,
    );
  }

  delete(id: string): Promise<void> {
    return this.run('readwrite', (s) => s.delete(id)).then(
      () => undefined,
      () => undefined,
    );
  }
}
