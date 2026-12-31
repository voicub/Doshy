import { injectable } from 'inversify';
import { inIngress } from '@/core/utils/base-path.utils';
import type { IOfflineWorker } from '@/features/offline/domain/offline-worker.service.interface';
import { CACHE_PREFIX, workerUrl } from '@/features/offline/domain/sw-rules.utils';

const UPDATE_CHECK_MS = 60 * 60 * 1000; // a kiosk may never navigate: ask for a new worker once an hour

const isDoshyWorker = (r: ServiceWorkerRegistration): boolean =>
  [r.active, r.waiting, r.installing].some(
    (w) => w !== null && new URL(w.scriptURL).pathname === '/sw.js',
  );

/** Unregister Doshy's worker and delete every Doshy cache. Other sites' workers and caches are not touched (ours are named `doshy-*`). */
async function removeWorker(): Promise<void> {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.filter(isDoshyWorker).map((r) => r.unregister()));
  for (const name of await caches.keys())
    if (name.startsWith(CACHE_PREFIX)) await caches.delete(name);
}

@injectable()
export class OfflineWorkerService implements IOfflineWorker {
  private started = false;
  private updateTimer: NodeJS.Timeout | undefined;
  private unwatch: (() => void) | undefined;
  private generation = 0; // `stop` bumps it: a registration that finishes after a stop opens nothing

  supported(): boolean {
    // Not inside Home Assistant's ingress: the worker's rules name root paths (`/`, `/_next/static/`), which are different there, and Home Assistant's own page owns the origin's worker.
    return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !inIngress();
  }

  async start(onWaiting: (worker: ServiceWorker) => void): Promise<void> {
    if (this.started || !this.supported()) return;
    this.started = true;
    const mine = this.generation;
    try {
      if (process.env.NODE_ENV !== 'production') return await removeWorker();
      const version = process.env.NEXT_PUBLIC_DOSHY_VERSION ?? 'dev';
      const reg = await navigator.serviceWorker.register(workerUrl(version), { scope: '/' });
      if (mine === this.generation) this.watch(reg, onWaiting, mine);
    } catch {
      /* no worker (private window, blocked storage): the app works as it always did */
    }
  }

  stop(): void {
    this.generation++;
    clearInterval(this.updateTimer);
    this.updateTimer = undefined;
    this.unwatch?.();
    this.unwatch = undefined;
    this.started = false;
  }

  async clearCache(): Promise<void> {
    if (!this.supported()) return;
    await removeWorker();
    location.reload();
  }

  applyUpdate(waiting: ServiceWorker): void {
    let reloaded = false;
    // Added only now: the first install also fires `controllerchange` (the new worker claims the page), which must not reload anything.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      location.reload();
    });
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }

  private watch(
    reg: ServiceWorkerRegistration,
    onWaiting: (worker: ServiceWorker) => void,
    mine: number,
  ): void {
    // Offer an update only when a worker already controls this page: on the very first install there is nothing to replace.
    const offer = () => {
      if (reg.waiting && navigator.serviceWorker.controller) onWaiting(reg.waiting);
    };
    offer();
    const found = () => {
      const next = reg.installing;
      next?.addEventListener('statechange', () => {
        if (next.state === 'installed' && mine === this.generation) offer(); // a worker that finishes after `stop` offers nothing
      });
    };
    reg.addEventListener('updatefound', found);
    this.unwatch = () => reg.removeEventListener('updatefound', found);
    this.updateTimer = setInterval(() => void reg.update().catch(() => undefined), UPDATE_CHECK_MS);
  }
}
