import assert from 'node:assert/strict';
import { vi } from 'vitest';

/**
 * One set of assertions for every store, hook or service that follows the lifecycle rule (docs/lifecycle-memory.md):
 * after `init` the counters show resources, after `destroy` they are zero and the large state is released, a second `init`
 * works, `init, destroy, init` overlapped keeps ONE set, and an answer that arrives after `destroy` opens and writes nothing.
 *
 * The counters are fakes of the browser: fake timers, a document and a window that remember their listeners, observers that
 * remember `observe` / `disconnect`, and `URL.createObjectURL` / `revokeObjectURL` that remember what is still alive.
 * Install in `beforeEach`, restore in `afterEach`.
 */

export type Resources = {
  timers: number;
  listeners: number;
  observers: number;
  objectUrls: number;
};

class CountingTarget extends EventTarget {
  hidden = false;
  readonly live = new Set<string>();
  private readonly keys = new Map<EventListenerOrEventListenerObject, number>();
  private nextKey = 1;
  private key(type: string, fn: EventListenerOrEventListenerObject): string {
    let id = this.keys.get(fn);
    if (!id) this.keys.set(fn, (id = this.nextKey++));
    return `${type}#${id}`;
  }
  override addEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (!fn) return;
    this.live.add(this.key(type, fn));
    super.addEventListener(type, fn, options);
  }
  override removeEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (!fn) return;
    this.live.delete(this.key(type, fn));
    super.removeEventListener(type, fn, options);
  }
  show(hidden: boolean): void {
    this.hidden = hidden;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

const liveObservers = new Set<object>();
class FakeObserver {
  observe(): void {
    liveObservers.add(this);
  }
  unobserve(): void {}
  disconnect(): void {
    liveObservers.delete(this);
  }
  takeRecords(): unknown[] {
    return [];
  }
}

export type BrowserFakes = {
  document: CountingTarget;
  window: CountingTarget;
  /** What is alive right now. */
  resources: () => Resources;
  restore: () => void;
};

/** Fake timers, document, window, observers and object URLs. Call `restore()` in `afterEach`. */
export function installBrowserFakes(): BrowserFakes {
  vi.useFakeTimers();
  const doc = new CountingTarget();
  const win = new CountingTarget();
  liveObservers.clear();
  const urls = new Set<string>();
  let n = 0;
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', Object.assign(win, { setTimeout, clearTimeout, setInterval, clearInterval }));
  vi.stubGlobal('ResizeObserver', FakeObserver);
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('MutationObserver', FakeObserver);
  const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:fake/${n++}`;
    urls.add(url);
    return url;
  });
  const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
    urls.delete(url);
  });
  return {
    document: doc,
    window: win,
    resources: () => ({
      timers: vi.getTimerCount(),
      listeners: doc.live.size + win.live.size,
      observers: liveObservers.size,
      objectUrls: urls.size,
    }),
    restore: () => {
      createObjectURL.mockRestore();
      revokeObjectURL.mockRestore();
      liveObservers.clear();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    },
  };
}

const total = (r: Resources): number => r.timers + r.listeners + r.observers + r.objectUrls;

export type Cycle = {
  fakes: BrowserFakes;
  /** Starts the store's resources (the effect of the screen that owns it). May be async. */
  init: () => unknown;
  /** The cleanup of that effect. */
  destroy: () => void;
  /** A number that is 0 when the large state (rows, series, blobs, maps) is released. */
  large?: () => number;
  /** Lets in-flight work finish (fake timers and microtasks). */
  settle?: () => Promise<unknown>;
  /** Set to false for a store that holds large state but opens no timer or listener of its own. */
  opens?: boolean;
};

async function settle(c: Cycle): Promise<void> {
  if (c.settle) await c.settle();
  else await vi.advanceTimersByTimeAsync(0);
}

/**
 * The common contract: init shows resources, destroy shows none and releases the large state, a second init works, and an init
 * that overlaps a destroy and a new init (React StrictMode, a quick remount) keeps one set only.
 */
export async function expectInitDestroyCycle(c: Cycle): Promise<void> {
  const { fakes } = c;
  const opens = c.opens ?? true;
  const idle = total(fakes.resources());
  await c.init();
  await settle(c);
  const first = fakes.resources();
  if (opens) assert.ok(total(first) > idle, 'init must start something (timer, listener, observer, url)');
  c.destroy();
  await settle(c);
  assert.equal(total(fakes.resources()), idle, `destroy must leave nothing alive: ${JSON.stringify(fakes.resources())}`);
  if (c.large) assert.equal(c.large(), 0, 'destroy must release the large state');

  await c.init();
  await settle(c);
  assert.deepEqual(fakes.resources(), first, 'a second init opens the same set');
  c.destroy();
  await settle(c);
  assert.equal(total(fakes.resources()), idle);

  const a = c.init();
  c.destroy();
  const b = c.init();
  await Promise.all([a, b]);
  await settle(c);
  assert.deepEqual(fakes.resources(), first, 'init, destroy, init overlapped keeps one set');
  c.destroy();
  await settle(c);
  assert.equal(total(fakes.resources()), idle, 'the overlapped set is released too');
  if (c.large) assert.equal(c.large(), 0);
}

export type LateAnswer = {
  fakes: BrowserFakes;
  /** Starts the store with its answer held back; resolves nothing until `answer()` is called. */
  init: () => unknown;
  destroy: () => void;
  /** Delivers the held answer (resolves the pending fetch). */
  answer: () => void | Promise<void>;
  /** A number that is 0 while the store holds no large state. */
  large: () => number;
  settle?: () => Promise<unknown>;
};

/** An answer that arrives after `destroy()` must not open a resource or write state. */
export async function expectLateAnswerIgnored(c: LateAnswer): Promise<void> {
  const idle = total(c.fakes.resources());
  const started = c.init();
  c.destroy();
  await c.answer();
  await started;
  if (c.settle) await c.settle();
  else await vi.advanceTimersByTimeAsync(0);
  assert.equal(total(c.fakes.resources()), idle, 'a late answer must not open a resource');
  assert.equal(c.large(), 0, 'a late answer must not write state');
}

/** A promise that is settled from outside: the held answer of `expectLateAnswerIgnored`. */
export function deferred<T = void>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
