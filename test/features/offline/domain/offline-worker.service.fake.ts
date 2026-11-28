import { FakeBase } from '@test/support/fake-base';
import type { IOfflineWorker } from '@/features/offline/domain/offline-worker.service.interface';

/**
 * The offline worker as the page sees it. `offer` is a newer worker finishing its install: it reaches whoever called `start`. `cleared` counts the caches thrown away
 * and `applied` the workers told to take over.
 */
export class FakeOfflineWorker extends FakeBase<keyof IOfflineWorker> implements IOfflineWorker {
  isSupported = true;
  cleared = 0;
  applied: ServiceWorker[] = [];
  private onWaiting: ((worker: ServiceWorker) => void) | null = null;

  supported(): boolean {
    this.record('supported', []);
    return this.isSupported;
  }

  async start(onWaiting: (worker: ServiceWorker) => void): Promise<void> {
    await this.enter('start', []);
    this.onWaiting = onWaiting;
  }

  stop(): void {
    this.record('stop', []);
    this.onWaiting = null;
  }

  async clearCache(): Promise<void> {
    await this.enter('clearCache', []);
    this.cleared++;
  }

  applyUpdate(waiting: ServiceWorker): void {
    this.record('applyUpdate', [waiting]);
    this.applied.push(waiting);
  }

  /** A newer worker is waiting; heard only while started. */
  offer(worker: ServiceWorker): void {
    this.onWaiting?.(worker);
  }
}
