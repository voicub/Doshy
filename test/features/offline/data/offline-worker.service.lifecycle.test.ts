import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineWorkerService } from '@/features/offline/data/offline-worker.service';
import {
  deferred,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';

type Listener = () => void;

function stubRegistration(gate?: Promise<void>) {
  const listeners = new Set<Listener>();
  const reg = {
    active: null,
    waiting: null,
    installing: null,
    addEventListener: (_t: string, fn: Listener) => listeners.add(fn),
    removeEventListener: (_t: string, fn: Listener) => listeners.delete(fn),
    update: async () => {},
  };
  vi.stubGlobal('navigator', {
    serviceWorker: {
      controller: null,
      register: async () => {
        await gate;
        return reg;
      },
    },
  });
  return listeners;
}

describe('OfflineWorkerService lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    fakes = installBrowserFakes();
    vi.stubEnv('NODE_ENV', 'production');
  });
  afterEach(() => {
    fakes.restore();
    vi.unstubAllEnvs();
  });

  it('stop removes the update timer and the registration listener, a second start opens the same set', async () => {
    const listeners = stubRegistration();
    const svc = new OfflineWorkerService();
    await svc.start(vi.fn());
    expect(fakes.resources().timers).toBe(1);
    expect(listeners.size).toBe(1);
    svc.stop();
    expect(fakes.resources().timers).toBe(0);
    expect(listeners.size).toBe(0);
    await svc.start(vi.fn());
    expect(fakes.resources().timers).toBe(1);
    expect(listeners.size).toBe(1);
    svc.stop();
  });

  it('a registration that finishes after stop opens nothing, and start stop start keeps one set', async () => {
    const gate = deferred();
    const listeners = stubRegistration(gate.promise);
    const svc = new OfflineWorkerService();
    const a = svc.start(vi.fn());
    svc.stop();
    const b = svc.start(vi.fn());
    gate.resolve();
    await Promise.all([a, b]);
    expect(fakes.resources().timers).toBe(1);
    expect(listeners.size).toBe(1);
    svc.stop();
    expect(fakes.resources().timers).toBe(0);
  });
  it('a worker that finishes installing after stop offers nothing', async () => {
    const found: Listener[] = [];
    const changed: Listener[] = [];
    const waiting = {};
    const installing = {
      state: 'installing',
      addEventListener: (_t: string, fn: Listener) => changed.push(fn),
    };
    const reg = {
      waiting: null as object | null,
      installing,
      addEventListener: (_t: string, fn: Listener) => found.push(fn),
      removeEventListener: () => undefined,
      update: async () => {},
    };
    vi.stubGlobal('navigator', {
      serviceWorker: { controller: {}, register: async () => reg },
    });
    const onWaiting = vi.fn();
    const svc = new OfflineWorkerService();
    await svc.start(onWaiting);
    found[0]();
    svc.stop();
    reg.waiting = waiting;
    installing.state = 'installed';
    changed[0]();
    expect(onWaiting).not.toHaveBeenCalled();
  });
});
