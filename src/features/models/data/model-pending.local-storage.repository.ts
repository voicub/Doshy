import { injectable } from 'inversify';
import type {
  IModelPendingQueue,
  PendingModels,
} from '@/features/models/domain/model-pending.repository.interface';

const PENDING_KEY = 'housey-db-pending';

const without = (ids: string[], id: string) => ids.filter((x) => x !== id);
const strings = (v: unknown[]) => v.filter((x): x is string => typeof x === 'string');

/** What still has to reach the server, kept in localStorage so it survives a reload. */
@injectable()
export class ModelPendingLocalStorageRepository implements IModelPendingQueue {
  read(): PendingModels {
    try {
      const p: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
      if (p && typeof p === 'object' && 'put' in p && 'del' in p && Array.isArray(p.put) && Array.isArray(p.del))
        return { put: strings(p.put), del: strings(p.del) };
    } catch {
      /* none */
    }
    return { put: [], del: [] };
  }

  queue(which: keyof PendingModels, id: string): void {
    const p = this.read();
    const next: PendingModels = { put: without(p.put, id), del: without(p.del, id) };
    next[which].push(id);
    this.write(next);
  }

  settle(id: string): void {
    const p = this.read();
    this.write({ put: without(p.put, id), del: without(p.del, id) });
  }

  private write(p: PendingModels): void {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    } catch {
      /* storage full or blocked: the next start re-checks which models the server lacks */
    }
  }
}
