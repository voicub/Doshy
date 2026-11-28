import type {
  IModelPendingQueue,
  PendingModels,
} from '@/features/models/domain/model-pending.repository.interface';
import { FakeBase } from '@test/support/fake-base';

/** The queue of uploads and deletions that wait for the server, in memory; a re-queued id moves to the end of its list like the real one. */
export class FakeModelPendingQueue
  extends FakeBase<keyof IModelPendingQueue>
  implements IModelPendingQueue
{
  private state: PendingModels = { put: [], del: [] };

  read(): PendingModels {
    this.record('read', []);
    return { put: [...this.state.put], del: [...this.state.del] };
  }

  queue(which: keyof PendingModels, id: string): void {
    this.record('queue', [which, id]);
    const next = {
      put: this.state.put.filter((x) => x !== id),
      del: this.state.del.filter((x) => x !== id),
    };
    this.state = { ...next, [which]: [...next[which], id] };
  }

  settle(id: string): void {
    this.record('settle', [id]);
    this.state = {
      put: this.state.put.filter((x) => x !== id),
      del: this.state.del.filter((x) => x !== id),
    };
  }
}
