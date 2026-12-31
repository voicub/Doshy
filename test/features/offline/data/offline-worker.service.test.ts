import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineWorkerService } from '@/features/offline/data/offline-worker.service';

type Listener = () => void;

class FakeWorker {
  state = 'installed';
  posted: unknown[] = [];
  private readonly listeners = new Map<string, Listener[]>();
  constructor(readonly scriptURL = 'https://doshy.test/sw.js') {}
  addEventListener(type: string, fn: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  postMessage(message: unknown) {
    this.posted.push(message);
  }
  emit(type: string) {
    for (const fn of this.listeners.get(type) ?? []) fn();
  }
}

class FakeRegistration {
  active: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  updates = 0;
  unregistered = false;
  private readonly listeners = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((l) => l !== fn),
    );
  }
  emit(type: string) {
    for (const fn of this.listeners.get(type) ?? []) fn();
  }
  async update() {
    this.updates++;
  }
  async unregister() {
    this.unregistered = true;
    return true;
  }
}

/** The browser around the worker: its registrations, its caches, and a page that can be reloaded. */
function stubBrowser(opts: { controlled?: boolean } = {}) {
  const reg = new FakeRegistration();
  const registered: string[] = [];
  const container = {
    controller: opts.controlled ? {} : null,
    register: vi.fn(async (url: string) => {
      registered.push(url);
      return reg;
    }),
    getRegistrations: vi.fn(async () => [reg]),
    listeners: [] as Listener[],
    addEventListener(_t: string, fn: Listener) {
      this.listeners.push(fn);
    },
  };
  const stored = new Set(['doshy-static-v1', 'doshy-data-v1', 'other-site-cache']);
  vi.stubGlobal('navigator', { serviceWorker: container });
  vi.stubGlobal('caches', {
    keys: async () => [...stored],
    delete: async (name: string) => stored.delete(name),
  });
  const reload = vi.fn();
  vi.stubGlobal('location', { reload });
  return { reg, container, registered, stored, reload };
}

describe('OfflineWorkerService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is unsupported where the browser has no service worker', () => {
    vi.stubGlobal('navigator', {});
    expect(new OfflineWorkerService().supported()).toBe(false);
  });

  it('does nothing inside Home Assistant ingress: the worker names root paths and the page does not own the origin', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const b = stubBrowser();
    vi.stubGlobal('window', { __DOSHY_BASE__: '/api/hassio_ingress/tok' });
    const svc = new OfflineWorkerService();
    expect(svc.supported()).toBe(false);
    await svc.start(vi.fn());
    expect(b.registered).toEqual([]);
    await svc.clearCache();
    expect(b.container.getRegistrations).not.toHaveBeenCalled();
  });

  describe('in a production build', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('NEXT_PUBLIC_DOSHY_VERSION', '1.2.3');
    });

    it('registers the worker of this version once', async () => {
      const b = stubBrowser();
      const svc = new OfflineWorkerService();
      await svc.start(vi.fn());
      await svc.start(vi.fn());
      expect(b.registered).toEqual(['/sw.js?v=1.2.3']);
    });

    it('offers a waiting update only when a worker already controls the page', async () => {
      const first = stubBrowser({ controlled: false });
      first.reg.waiting = new FakeWorker();
      const seenFirst = vi.fn();
      await new OfflineWorkerService().start(seenFirst);
      expect(seenFirst).not.toHaveBeenCalled(); // the very first install: nothing to replace

      const second = stubBrowser({ controlled: true });
      second.reg.waiting = new FakeWorker();
      const seen = vi.fn();
      await new OfflineWorkerService().start(seen);
      expect(seen).toHaveBeenCalledWith(second.reg.waiting);
    });

    it('offers an update that finishes installing later', async () => {
      const b = stubBrowser({ controlled: true });
      const seen = vi.fn();
      await new OfflineWorkerService().start(seen);
      const next = new FakeWorker();
      b.reg.installing = next;
      b.reg.emit('updatefound');
      next.emit('statechange');
      expect(seen).not.toHaveBeenCalled(); // not waiting yet
      b.reg.waiting = next;
      next.emit('statechange');
      expect(seen).toHaveBeenCalledWith(next);
    });

    it('asks for a newer worker once an hour until stopped', async () => {
      const b = stubBrowser();
      const svc = new OfflineWorkerService();
      await svc.start(vi.fn());
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
      expect(b.reg.updates).toBe(3);
      svc.stop();
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
      expect(b.reg.updates).toBe(3);
    });

    it('works as it always did when registering is refused', async () => {
      const b = stubBrowser();
      b.container.register.mockRejectedValue(new Error('private window'));
      await expect(new OfflineWorkerService().start(vi.fn())).resolves.toBeUndefined();
    });
  });

  describe('in development', () => {
    it('removes the worker and the caches an earlier production run left, never registering', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      const b = stubBrowser();
      b.reg.active = new FakeWorker();
      await new OfflineWorkerService().start(vi.fn());
      expect(b.registered).toEqual([]);
      expect(b.reg.unregistered).toBe(true);
      expect([...b.stored]).toEqual(['other-site-cache']);
    });
  });

  describe('clearCache', () => {
    it('unregisters only the Doshy worker, deletes only Doshy caches and reloads', async () => {
      const b = stubBrowser();
      b.reg.active = new FakeWorker('https://doshy.test/sw.js');
      await new OfflineWorkerService().clearCache();
      expect(b.reg.unregistered).toBe(true);
      expect([...b.stored]).toEqual(['other-site-cache']);
      expect(b.reload).toHaveBeenCalledTimes(1);
    });

    it("leaves another site's worker alone", async () => {
      const b = stubBrowser();
      b.reg.active = new FakeWorker('https://doshy.test/other-worker.js');
      await new OfflineWorkerService().clearCache();
      expect(b.reg.unregistered).toBe(false);
    });

    it('does nothing where workers are not supported', async () => {
      vi.stubGlobal('navigator', {});
      const reload = vi.fn();
      vi.stubGlobal('location', { reload });
      await new OfflineWorkerService().clearCache();
      expect(reload).not.toHaveBeenCalled();
    });
  });

  describe('applyUpdate', () => {
    it('tells the waiting worker to take over and reloads the page once when it has', () => {
      const b = stubBrowser({ controlled: true });
      const waiting = new FakeWorker();
      new OfflineWorkerService().applyUpdate(waiting as unknown as ServiceWorker);
      expect(waiting.posted).toEqual([{ type: 'SKIP_WAITING' }]);
      expect(b.reload).not.toHaveBeenCalled(); // not before the new worker has taken over
      for (const fn of b.container.listeners) fn();
      for (const fn of b.container.listeners) fn();
      expect(b.reload).toHaveBeenCalledTimes(1);
    });
  });
});
